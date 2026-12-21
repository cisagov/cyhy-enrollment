"""Cross-field validation and asset parsing.

Implements the numbered rules in api/openapi.yaml (POST /enrollments
description). Structural/shape validation is handled by models.py;
everything here needs more than one field, the clock, or a lookup table.
"""

# Standard Python Libraries
import calendar
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
import ipaddress
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Third-Party Libraries
import idna

from .models import EnrollmentSubmission

# The leading length lookahead (253 max) bounds the nested-quantifier
# backtracking DUO138 worries about.
_DOMAIN_RE = re.compile(  # noqa: DUO138
    r"^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+"
    r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$"
)

_UNRESERVED = frozenset(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"
)
_PCT_RE = re.compile(r"%([0-9A-Fa-f]{2})")
_URL_SPLIT_RE = re.compile(r"^(https?://[^/?#]*)(.*)$")


def _pct_normalize(s: str) -> str:
    """Normalize percent-escapes per RFC 3986 syntax rules.

    Decode unreserved escapes and uppercase the rest. For duplicate
    COMPARISON only -- stored values keep the submitter's encoding.
    """

    def repl(m: re.Match) -> str:
        ch = chr(int(m.group(1), 16))
        return ch if ch in _UNRESERVED else "%" + m.group(1).upper()

    return _PCT_RE.sub(repl, s)


def duplicate_key(kind: str, value: str) -> str:
    """Return the comparison key for duplicate detection.

    Mirrors duplicateKey() in frontend/src/lib/assetValidation.ts. URLs
    compare with the path/query percent-normalized and an empty path
    equal to '/'.
    """
    if kind != "url":
        return value
    m = _URL_SPLIT_RE.match(value)
    assert m is not None  # nosec B101 -- normalized parse_was_entry output
    rest = m.group(2)
    return m.group(1) + ("/" if rest == "" else _pct_normalize(rest))


def _ip_interval(value: str) -> tuple[int, int, int]:
    """Return (version, start, end) of a NORMALIZED VS entry.

    Accepts CIDR or range form; mirrors intervalOf() in
    frontend/src/lib/assetValidation.ts.
    """
    if "-" in value:
        a, b = value.split("-")
        sa, sb = ipaddress.ip_address(a), ipaddress.ip_address(b)
        return (sa.version, int(sa), int(sb))
    net = ipaddress.ip_network(value)
    return (net.version, int(net.network_address), int(net.broadcast_address))


@dataclass
class FieldError:
    """One validation failure, addressable by the client."""

    path: str  # JSON Pointer into the request body
    code: str
    message: str
    line: int | None = None  # 1-based line in rawText for asset errors

    def as_dict(self) -> dict:
        """Return the error as a problem-details member dict."""
        d: dict[str, str | int] = {
            "path": self.path,
            "code": self.code,
            "message": self.message,
        }
        if self.line is not None:
            d["line"] = self.line
        return d


def split_raw(raw_text: str) -> list[str]:
    """Split an asset list on newlines and commas, dropping empties."""
    return [p.strip() for p in re.split(r"[\n,]+", raw_text) if p.strip()]


def _public(net_or_addr) -> bool:
    # is_global alone is not enough: Python reports some IPv6 multicast
    # (e.g. ff02::1) as global.
    return net_or_addr.is_global and not net_or_addr.is_multicast


def _reject_v4_mapped(addr) -> None:
    # ::ffff:8.8.8.8 is public space, just written wrong; say so instead
    # of the misleading "non-public" error.
    mapped = getattr(addr, "ipv4_mapped", None)
    if mapped is not None:
        raise ValueError(
            f"IPv4-mapped address; enter the IPv4 address directly ({mapped})"
        )


def parse_vs_entry(entry: str) -> str:
    """Normalize one VS entry (IPv4/IPv6 CIDR, dash range, or address).

    Raises ValueError with a user-facing message on any problem.
    IPv6 never contains "-", so dash-splitting for ranges stays safe.
    """
    if "-" in entry:
        start_s, _, end_s = entry.partition("-")
        try:
            start = ipaddress.ip_address(start_s.strip())
            end = ipaddress.ip_address(end_s.strip())
        except ValueError:
            raise ValueError("not a valid IP range (start-end)") from None
        _reject_v4_mapped(start)
        _reject_v4_mapped(end)
        if start.version != end.version:
            raise ValueError("range endpoints must be the same IP version")
        # Compared as integers: the version check above guarantees the
        # same family, but mypy cannot narrow the v4/v6 union.
        if int(start) > int(end):
            raise ValueError("range start is greater than range end")
        if not (_public(start) and _public(end)):
            raise ValueError("range includes non-public address space")
        return f"{start}-{end}"
    try:
        if "/" in entry:
            net = ipaddress.ip_network(entry, strict=True)
        else:
            addr = ipaddress.ip_address(entry)
            net = ipaddress.ip_network(f"{addr}/{addr.max_prefixlen}")
    except ipaddress.NetmaskValueError:
        raise ValueError("invalid CIDR prefix length") from None
    except ValueError as exc:
        if "has host bits set" in str(exc):
            raise ValueError("CIDR has host bits set") from None
        raise ValueError("not a valid IP address or CIDR") from None
    _reject_v4_mapped(net.network_address)
    if not _public(net):
        raise ValueError("non-public address space")
    return str(net)


def _punycode(host: str) -> str:
    """Lowercase + IDNA 2008/UTS-46 punycode (what goes on the wire).

    Uses the `idna` package, not the stdlib codec: the stdlib is IDNA 2003
    and disagrees with browsers on e.g. German sharp-s. The client mirror
    uses the platform URL API (also UTS-46); emoji and other
    IDNA-2008-disallowed labels are the residual divergence -- the URL API
    permits them, this rejects them, and the server is authoritative.
    """
    try:
        return idna.encode(host, uts46=True).decode()
    except idna.IDNAError:
        raise ValueError("invalid-idn") from None


def parse_was_entry(entry: str) -> str:
    """Normalize one WAS entry (absolute http(s) URL, DNS-name host)."""
    parts = urlsplit(entry)
    if parts.scheme not in ("http", "https"):
        raise ValueError("URL must start with http:// or https://")
    if parts.username is not None:
        raise ValueError("URL must not include credentials")
    host = parts.hostname or ""
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise ValueError("URL host must be a DNS name, not an IP address")
    try:
        ascii_host = _punycode(host)
    except ValueError:
        raise ValueError("URL host is not a valid DNS name") from None
    if not _DOMAIN_RE.fullmatch(ascii_host):
        raise ValueError("URL host is not a valid DNS name")
    try:
        port = parts.port
    except ValueError:
        raise ValueError("URL port is not valid") from None
    netloc = ascii_host if port is None else f"{ascii_host}:{port}"
    rest = urlsplit(entry)._replace(scheme="", netloc="")
    return f"{parts.scheme.lower()}://{netloc}{rest.geturl()}"


def parse_domain_entry(entry: str) -> str:
    """Normalize one bare-domain entry (no scheme/path/port)."""
    if "://" in entry or entry.lower().startswith("http"):
        raise ValueError("enter the bare domain without http(s)://")
    if "/" in entry or ":" in entry or any(c.isspace() for c in entry):
        raise ValueError("domain must not contain a path, port, or spaces")
    try:
        ascii_domain = _punycode(entry)
    except ValueError:
        raise ValueError("not a valid domain name (expected e.g. agency.gov)") from None
    if not _DOMAIN_RE.fullmatch(ascii_domain):
        raise ValueError("not a valid domain name (expected e.g. agency.gov)")
    return ascii_domain


_PARSERS = {
    "ip": parse_vs_entry,
    "url": parse_was_entry,
    "domain": parse_domain_entry,
}


def parse_assets(
    asset_kind: str, raw_text: str
) -> tuple[list[str], list[tuple[int, str]]]:
    """Parse rawText into normalized entries.

    Returns (entries, errors) where errors are (1-based line, message).
    This is the authoritative "Verify Format" implementation.
    """
    parser = _PARSERS[asset_kind]
    entries: list[str] = []
    errors: list[tuple[int, str]] = []
    for lineno, item in enumerate(split_raw(raw_text), start=1):
        try:
            entries.append(parser(item))
        except ValueError as exc:
            errors.append((lineno, f"{item!r}: {exc}"))
    return entries, errors


def one_month_from(d: date) -> date:
    """Return the same day next month, clamped to its last day."""
    year, month = (d.year + 1, 1) if d.month == 12 else (d.year, d.month + 1)
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def _expand_applies_to(
    applies_to: Sequence[str], selected: set[str], path: str
) -> tuple[set[str], list[FieldError]]:
    errors = []
    if "all" in applies_to:
        if len(applies_to) > 1:
            errors.append(
                FieldError(
                    path,
                    "applies_to_all_not_alone",
                    '"all" must be the only appliesTo value',
                )
            )
        return set(selected), errors
    named = set(applies_to)
    for svc_id in sorted(named - selected):
        errors.append(
            FieldError(
                path,
                "applies_to_unknown_service",
                f"{svc_id} is not a submitted service",
            )
        )
    return named & selected, errors


def validate_submission(
    sub: EnrollmentSubmission,
    sector_row: dict | None,
    service_asset_kinds: dict[str, str],
    today_fn=date.today,
) -> list[FieldError]:
    """Apply cross-field rules 2-9; return all failures found.

    `sector_row` is the sector lookup row ({"group_label", "is_other"}) or
    None if the submitted sector id does not exist. `service_asset_kinds`
    maps service id -> asset_kind from the service lookup table.
    """
    errors: list[FieldError] = []
    org = sub.organization

    # Rule 2: sector exists; other-description iff sector is "other".
    if sector_row is None:
        errors.append(
            FieldError(
                "/organization/sector",
                "sector_unknown",
                f"unknown sector {org.sector!r}",
            )
        )
    else:
        if sector_row["is_other"] and not org.sector_other_description:
            errors.append(
                FieldError(
                    "/organization/sectorOtherDescription",
                    "sector_other_description_required",
                    "a description is required when sector is Other",
                )
            )
        if not sector_row["is_other"] and org.sector_other_description:
            errors.append(
                FieldError(
                    "/organization/sectorOtherDescription",
                    "sector_other_description_forbidden",
                    "only allowed when sector is Other",
                )
            )

    # Rule 3: unique services; domainAssets only rides on VS.
    selected: set[str] = set()
    for i, svc in enumerate(sub.services):
        if svc.service in selected:
            errors.append(
                FieldError(
                    f"/services/{i}/service",
                    "service_duplicate",
                    f"{svc.service} appears more than once",
                )
            )
        selected.add(svc.service)
        if svc.domain_assets is not None and svc.service != "VS":
            errors.append(
                FieldError(
                    f"/services/{i}/domainAssets",
                    "domain_assets_unsupported",
                    "domainAssets is only allowed for Vulnerability Scanning",
                )
            )

    # Rules 4-5: technical POC assignments and coverage.
    poc_covered: set[str] = set()
    for i, poc in enumerate(sub.technical_pocs):
        covered, errs = _expand_applies_to(
            poc.applies_to, selected, f"/technicalPocs/{i}/appliesTo"
        )
        errors.extend(errs)
        poc_covered |= covered
    for svc_id in sorted(selected - poc_covered):
        errors.append(
            FieldError(
                "/technicalPocs",
                "poc_service_uncovered",
                f"no technical POC covers {svc_id}",
            )
        )

    # Rules 4, 6: distribution emails -- exactly one per service.
    distro_counts: dict[str, int] = dict.fromkeys(selected, 0)
    for i, de in enumerate(sub.distribution_emails):
        covered, errs = _expand_applies_to(
            de.applies_to, selected, f"/distributionEmails/{i}/appliesTo"
        )
        errors.extend(errs)
        for svc_id in covered:
            distro_counts[svc_id] += 1
    for svc_id, n in sorted(distro_counts.items()):
        if n != 1:
            errors.append(
                FieldError(
                    "/distributionEmails",
                    "distribution_email_coverage",
                    f"{svc_id} must have exactly one distribution email (has {n})",
                )
            )

    # Rules 7-8 per service: scan date window, assets re-parse and match.
    for i, svc in enumerate(sub.services):
        ss = svc.scan_start
        if (ss.option == "specific_date") != (ss.date is not None):
            errors.append(
                FieldError(
                    f"/services/{i}/scanStart/date",
                    "scan_date_required",
                    "date is required iff option is specific_date",
                )
            )
        elif ss.date is not None:
            try:
                ZoneInfo(ss.timezone)
            except ZoneInfoNotFoundError:
                errors.append(
                    FieldError(
                        f"/services/{i}/scanStart/timezone",
                        "timezone_unknown",
                        f"unknown IANA timezone {ss.timezone!r}",
                    )
                )
            else:
                today = today_fn()
                if not (today <= ss.date <= one_month_from(today)):
                    errors.append(
                        FieldError(
                            f"/services/{i}/scanStart/date",
                            "scan_date_out_of_window",
                            "date must be between today and one month from today",
                        )
                    )

        # Rules 8-9 apply per asset set: the service's primary set
        # always, plus VS's optional domain set (validated as kind
        # "domain" regardless of the lookup, which describes the
        # primary set only).
        asset_sets = [
            (f"/services/{i}/assets", service_asset_kinds[svc.service], svc.assets)
        ]
        if svc.domain_assets is not None and svc.service == "VS":
            asset_sets.append(
                (f"/services/{i}/domainAssets", "domain", svc.domain_assets)
            )
        for base, kind, assets in asset_sets:
            parsed, line_errors = parse_assets(kind, assets.raw_text)
            for lineno, msg in line_errors:
                errors.append(
                    FieldError(
                        f"{base}/rawText",
                        "asset_format_invalid",
                        msg,
                        line=lineno,
                    )
                )
            if not line_errors and parsed != assets.entries:
                errors.append(
                    FieldError(
                        f"{base}/entries",
                        "asset_entries_mismatch",
                        "entries do not match the parsed rawText",
                    )
                )
            # Rule 9: entries must be unique after normalization within
            # each asset set (asset_duplicate), and VS IP entries must
            # not share address space: full containment is
            # asset_contained, partial overlap is asset_overlap.
            # Entries must arrive in the canonical non-overlapping form
            # the scanning backend normalizes to. Only when everything
            # parsed: otherwise entry positions do not line up with
            # token numbers and the format errors come first.
            if not line_errors:
                first_seen: dict[str, int] = {}
                distinct: list[tuple[int, str]] = []
                for lineno, value in enumerate(parsed, start=1):
                    key = duplicate_key(kind, value)
                    if key in first_seen:
                        errors.append(
                            FieldError(
                                f"{base}/rawText",
                                "asset_duplicate",
                                f"duplicate of entry {first_seen[key]}",
                                line=lineno,
                            )
                        )
                    else:
                        first_seen[key] = lineno
                        distinct.append((lineno, value))
                if kind == "ip":
                    # Sorted by (version, start, end desc): a container
                    # precedes its contents regardless of input order;
                    # an entry ending inside the furthest-reaching
                    # earlier interval of its version is fully
                    # contained.
                    ordered = sorted(
                        ((_ip_interval(v), ln, v) for ln, v in distinct),
                        key=lambda t: (t[0][0], t[0][1], -t[0][2]),
                    )
                    active: tuple[tuple[int, int, int], int, str] | None = None
                    for iv, ln, v in ordered:
                        if (
                            active is not None
                            and iv[0] == active[0][0]
                            and iv[1] <= active[0][2]
                        ):
                            contained = iv[2] <= active[0][2]
                            errors.append(
                                FieldError(
                                    f"{base}/rawText",
                                    (
                                        "asset_contained"
                                        if contained
                                        else "asset_overlap"
                                    ),
                                    (
                                        f"contained within {active[2]}"
                                        if contained
                                        else f"overlaps {active[2]}"
                                    )
                                    + f" (entry {active[1]})",
                                    line=ln,
                                )
                            )
                        if (
                            active is None
                            or iv[0] != active[0][0]
                            or iv[2] > active[0][2]
                        ):
                            active = (iv, ln, v)
            if assets.entry_method == "manual" and assets.source_file_name:
                errors.append(
                    FieldError(
                        f"{base}/sourceFileName",
                        "source_file_unexpected",
                        "sourceFileName is only allowed with file_import",
                    )
                )

    # Signature typed-XOR-drawn (schema oneOf, mirrored here for defense).
    sig = sub.signature
    if (sig.method == "typed") != (sig.typed_name is not None) or (
        sig.method == "drawn"
    ) != (sig.drawn_data is not None):
        errors.append(
            FieldError(
                "/signature",
                "signature_fields_mismatch",
                "typedName is required for typed, drawnData for drawn, never both",
            )
        )

    return errors
