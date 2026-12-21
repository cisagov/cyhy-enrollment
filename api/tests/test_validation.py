"""Unit tests for asset parsing and cross-field validation."""

# Standard Python Libraries
from datetime import date

# Third-Party Libraries
from cyhy_enrollment_api.models import EnrollmentSubmission
from cyhy_enrollment_api.validation import (
    duplicate_key,
    one_month_from,
    parse_assets,
    parse_domain_entry,
    parse_vs_entry,
    parse_was_entry,
    validate_submission,
)
import pytest

ASSET_KINDS = {"VS": "ip", "WAS": "url"}
SECTOR_WATER = {"group_label": "Physical Infrastructure", "is_other": False}
SECTOR_LIFELINE = {"group_label": "Lifeline Services", "is_other": False}
SECTOR_OTHER = {"group_label": "Additional Options", "is_other": True}


def payload(**overrides) -> EnrollmentSubmission:
    base = {
        "idempotencyKey": "5f0c954b-5783-4442-a71f-5a7e4a1c0000",
        "attestation": {"confirmed": True, "version": "draft-1"},
        "acceptanceLetterVersion": "draft-1",
        "submitter": {
            "firstName": "Pat",
            "lastName": "Doe",
            "jobTitle": "CISO",
            "email": "pat@example.org",
            "phone": "555-555-0100",
        },
        "organization": {
            "name": "Example Water District",
            "website": "https://example.org",
            "employeeSize": "50-249",
            "customerSegment": "LOCAL",
            "address": {
                "line1": "1 Main St",
                "city": "Springfield",
                "county": "Sangamon",
                "stateTerritory": "IL",
                "zipPostal": "62701",
                "country": "United States of America",
            },
            "sector": "water-wastewater",
        },
        "services": [
            {
                "service": "VS",
                "scanStart": {"option": "right_away", "timezone": "America/Chicago"},
                "assets": {
                    "entryMethod": "manual",
                    "rawText": "8.8.8.0/24\n1.1.1.1",
                    "entries": ["8.8.8.0/24", "1.1.1.1/32"],
                },
            }
        ],
        "technicalPocs": [
            {
                "firstName": "Sam",
                "lastName": "Roe",
                "email": "sam@example.org",
                "phone": "555-555-0101",
                "appliesTo": ["all"],
            }
        ],
        "distributionEmails": [{"email": "reports@example.org", "appliesTo": ["all"]}],
        "passwordDeliveryMethod": "distribution_email",
        "signature": {"method": "typed", "typedName": "Pat Doe"},
    }
    base.update(overrides)
    return EnrollmentSubmission.model_validate(base)


def codes(sub, sector=SECTOR_WATER):
    return {e.code for e in validate_submission(sub, sector, ASSET_KINDS)}


class TestVsParser:
    def test_cidr_single_and_range(self):
        assert parse_vs_entry("8.8.8.0/24") == "8.8.8.0/24"
        assert parse_vs_entry("1.1.1.1") == "1.1.1.1/32"
        assert parse_vs_entry("1.1.1.1 - 1.1.1.9") == "1.1.1.1-1.1.1.9"

    def test_ipv6(self):
        # Vectors shared verbatim with the client mirror
        # (frontend/src/lib/assetValidation.test.ts) -- keep in sync.
        assert parse_vs_entry("2600:1f18::/32") == "2600:1f18::/32"
        assert parse_vs_entry("2606:4700::1111") == "2606:4700::1111/128"
        assert parse_vs_entry("2606:4700:0:0:0:0:0:1111") == "2606:4700::1111/128"
        assert parse_vs_entry("2606:4700::AAAA") == "2606:4700::aaaa/128"
        assert (
            parse_vs_entry("2606:4700::1 - 2606:4700::ff")
            == "2606:4700::1-2606:4700::ff"
        )
        # RFC 5952 compression: longest zero run wins, leftmost on ties.
        assert parse_vs_entry("2600:0:0:2:0:0:0:4") == "2600:0:0:2::4/128"
        assert parse_vs_entry("2600:0:0:2:0:0:3:4") == "2600::2:0:0:3:4/128"

    def test_v4_mapped_guidance(self):
        with pytest.raises(
            ValueError,
            match=r"enter the IPv4 address directly \(8\.8\.8\.8\)",
        ):
            parse_vs_entry("::ffff:8.8.8.8")

    @pytest.mark.parametrize(
        "bad",
        [
            "10.0.0.0/8",  # private
            "127.0.0.1",  # loopback
            "198.51.100.1",  # TEST-NET-2, not globally routable
            "8.8.8.1/24",  # host bits set
            "8.8.8.8/33",  # bad prefix
            "1.1.1.9-1.1.1.1",  # inverted range
            "bogus",
            "fe80::1",  # link-local
            "fc00::1",  # unique-local
            "2001:db8::1",  # documentation
            "::1",  # loopback
            "ff02::1",  # multicast (Python calls it global!)
            "::ffff:8.8.8.8",  # IPv4-mapped: enter the IPv4 directly
            "2600:1f18::1/32",  # host bits set (v6)
            "2606:4700::1/129",  # bad prefix (v6)
            "2606:4700::1-8.8.8.8",  # mixed versions
            "1:::2",  # malformed
        ],
    )
    def test_rejects(self, bad):
        with pytest.raises(ValueError):
            parse_vs_entry(bad)


class TestWasParser:
    def test_normalizes(self):
        assert (
            parse_was_entry("HTTPS://Portal.Agency.GOV/path")
            == "https://portal.agency.gov/path"
        )

    def test_idn_punycode(self):
        # Vectors shared verbatim with the client mirror
        # (frontend/src/lib/assetValidation.test.ts) -- keep in sync.
        assert (
            parse_was_entry("https://mötorhead.net") == "https://xn--mtorhead-n4a.net"
        )
        assert (
            parse_was_entry("https://MÖTORHEAD.net:8443/Path?q=1")
            == "https://xn--mtorhead-n4a.net:8443/Path?q=1"
        )
        assert parse_was_entry("https://straße.de") == "https://xn--strae-oqa.de"

    @pytest.mark.parametrize(
        "bad",
        [
            "portal.agency.gov",  # no scheme
            "ftp://portal.agency.gov",  # wrong scheme
            "https://8.8.8.8/",  # IP host
            "https://nodots/",  # not a DNS name
            "https://user:pw@agency.gov/",  # credentials rejected both sides
            "https://a.gov:abc/",  # invalid port
        ],
    )
    def test_rejects(self, bad):
        with pytest.raises(ValueError):
            parse_was_entry(bad)


class TestDsParser:
    def test_normalizes(self):
        assert parse_domain_entry("Mail.Agency.GOV") == "mail.agency.gov"

    def test_idn_punycode(self):
        # Shared verbatim with the client mirror -- keep in sync.
        assert parse_domain_entry("mötorhead.net") == "xn--mtorhead-n4a.net"
        assert parse_domain_entry("MÖTORHEAD.NET") == "xn--mtorhead-n4a.net"
        assert parse_domain_entry("straße.de") == "xn--strae-oqa.de"

    @pytest.mark.parametrize(
        "bad",
        [
            "https://agency.gov",
            "http.agency",
            "agency.gov/path",
            "agency.gov:443",
            "agency gov",
            "localhost",
            "💩.la",  # IDNA 2008 disallows emoji; URL API would accept
        ],
    )
    def test_rejects(self, bad):
        with pytest.raises(ValueError):
            parse_domain_entry(bad)


def test_parse_assets_reports_lines():
    entries, errors = parse_assets("ip", "8.8.8.0/24, bogus\n10.0.0.1")
    assert entries == ["8.8.8.0/24"]
    assert [line for line, _ in errors] == [2, 3]


def test_one_month_from_clamps():
    assert one_month_from(date(2026, 1, 31)) == date(2026, 2, 28)
    assert one_month_from(date(2026, 12, 15)) == date(2027, 1, 15)


class TestEmailNormalization:
    def test_idn_domain_stored_as_punycode(self):
        sub = payload()
        data = sub.model_dump(by_alias=True)
        data["submitter"]["email"] = "lemmy@mötorhead.net"
        parsed = EnrollmentSubmission.model_validate(data)
        assert parsed.submitter.email == "lemmy@xn--mtorhead-n4a.net"

    def test_ascii_email_unchanged(self):
        assert payload().submitter.email == "pat@example.org"

    def test_signed_locale_defaults_and_roundtrips(self):
        assert payload().signed_locale == "en"
        data = payload().model_dump(by_alias=True)
        data["signedLocale"] = "es"
        assert EnrollmentSubmission.model_validate(data).signed_locale == "es"

    def test_unicode_mailbox_name_rejected(self):
        data = payload().model_dump(by_alias=True)
        data["submitter"]["email"] = "lëmmy@mötorhead.net"
        with pytest.raises(ValueError, match="must be ASCII"):
            EnrollmentSubmission.model_validate(data)


class TestCrossField:
    def test_happy_path(self):
        assert codes(payload()) == set()

    def test_unknown_sector(self):
        assert "sector_unknown" in {
            e.code for e in validate_submission(payload(), None, ASSET_KINDS)
        }

    def test_other_description_required(self):
        assert "sector_other_description_required" in codes(
            payload(), sector=SECTOR_OTHER
        )

    def test_domain_assets_only_on_vs(self):
        domain_set = {
            "entryMethod": "manual",
            "rawText": "agency.gov",
            "entries": ["agency.gov"],
        }
        on_was = payload(
            services=[
                {
                    "service": "WAS",
                    "scanStart": {"option": "right_away", "timezone": "UTC"},
                    "assets": {
                        "entryMethod": "manual",
                        "rawText": "https://a.org",
                        "entries": ["https://a.org"],
                    },
                    "domainAssets": domain_set,
                }
            ]
        )
        assert "domain_assets_unsupported" in codes(on_was)
        on_vs = payload(
            services=[
                {
                    "service": "VS",
                    "scanStart": {"option": "right_away", "timezone": "UTC"},
                    "assets": {
                        "entryMethod": "manual",
                        "rawText": "8.8.8.0/24",
                        "entries": ["8.8.8.0/24"],
                    },
                    "domainAssets": domain_set,
                }
            ]
        )
        assert "domain_assets_unsupported" not in codes(on_vs)

    def test_applies_to_unknown_service(self):
        bad = payload(
            technicalPocs=[
                {
                    "firstName": "Sam",
                    "lastName": "Roe",
                    "email": "s@e.org",
                    "phone": "555-555-0101",
                    "appliesTo": ["WAS"],
                }
            ]
        )
        got = codes(bad)
        assert "applies_to_unknown_service" in got
        assert "poc_service_uncovered" in got

    def test_distribution_exactly_one(self):
        two = payload(
            distributionEmails=[
                {"email": "a@e.org", "appliesTo": ["all"]},
                {"email": "b@e.org", "appliesTo": ["VS"]},
            ]
        )
        assert "distribution_email_coverage" in codes(two)

    def test_scan_date_window(self):
        svc = payload().services[0].model_dump(by_alias=True)
        svc["scanStart"] = {
            "option": "specific_date",
            "date": "2030-01-01",
            "timezone": "America/Chicago",
        }
        assert "scan_date_out_of_window" in codes(payload(services=[svc]))

    def test_entries_mismatch(self):
        svc = payload().services[0].model_dump(by_alias=True)
        svc["assets"]["entries"] = ["8.8.8.0/24"]
        assert "asset_entries_mismatch" in codes(payload(services=[svc]))

    def test_asset_line_error_reported(self):
        svc = payload().services[0].model_dump(by_alias=True)
        svc["assets"]["rawText"] = "8.8.8.0/24\n10.0.0.1"
        errs = validate_submission(payload(services=[svc]), SECTOR_WATER, ASSET_KINDS)
        line_errs = [e for e in errs if e.code == "asset_format_invalid"]
        assert line_errs and line_errs[0].line == 2

    def test_signature_mismatch(self):
        bad = payload(
            signature={
                "method": "drawn",
                "drawnData": "data:image/png;base64,AAAA",
                "typedName": "oops",
            }
        )
        assert "signature_fields_mismatch" in codes(bad)


def test_duplicate_key_percent_normalization():
    # Mirrors duplicateKey() in frontend/src/lib/assetValidation.ts.
    assert duplicate_key("url", "https://a.org/%66oo") == "https://a.org/foo"
    assert duplicate_key("url", "https://a.org") == "https://a.org/"
    assert duplicate_key("url", "https://a.org/a%2fb") == "https://a.org/a%2Fb"
    # Reserved characters stay encoded: %2F is NOT a path separator.
    assert duplicate_key("url", "https://a.org/a%2Fb") != duplicate_key(
        "url", "https://a.org/a/b"
    )
    assert duplicate_key("domain", "a.org") == "a.org"
    assert duplicate_key("ip", "8.8.8.0/24") == "8.8.8.0/24"


class TestAssetDuplicates:
    def _svc(self, service, raw, entries):
        svc = payload().services[0].model_dump(by_alias=True)
        svc["service"] = service
        svc["assets"] = {"entryMethod": "manual", "rawText": raw, "entries": entries}
        return svc

    def test_duplicate_domain_rejected_case_insensitively(self):
        svc = self._svc("VS", "8.8.8.0/24", ["8.8.8.0/24"])
        svc["domainAssets"] = {
            "entryMethod": "manual",
            "rawText": "agency.gov\nAGENCY.GOV",
            "entries": ["agency.gov", "agency.gov"],
        }
        errs = validate_submission(payload(services=[svc]), SECTOR_WATER, ASSET_KINDS)
        dups = [e for e in errs if e.code == "asset_duplicate"]
        assert dups and dups[0].line == 2
        assert dups[0].path == "/services/0/domainAssets/rawText"

    def test_duplicate_url_via_percent_encoding_rejected(self):
        svc = self._svc(
            "WAS",
            "https://a.org/foo\nhttps://a.org/%66oo",
            ["https://a.org/foo", "https://a.org/%66oo"],
        )
        assert "asset_duplicate" in codes(payload(services=[svc]))

    def test_empty_path_equals_slash(self):
        svc = self._svc(
            "WAS", "https://a.org\nhttps://a.org/", ["https://a.org", "https://a.org/"]
        )
        assert "asset_duplicate" in codes(payload(services=[svc]))

    def test_duplicate_ips_rejected(self):
        svc = self._svc("VS", "8.8.8.8\n8.8.8.8/32", ["8.8.8.8/32", "8.8.8.8/32"])
        assert "asset_duplicate" in codes(payload(services=[svc]))

    def test_contained_ip_rejected_either_order(self):
        svc = self._svc(
            "VS", "44.10.0.0/16\n44.10.20.0/24", ["44.10.0.0/16", "44.10.20.0/24"]
        )
        errs = validate_submission(payload(services=[svc]), SECTOR_WATER, ASSET_KINDS)
        hits = [e for e in errs if e.code == "asset_contained"]
        assert hits and hits[0].line == 2
        svc = self._svc(
            "VS", "44.10.20.0/24\n44.10.0.0/16", ["44.10.20.0/24", "44.10.0.0/16"]
        )
        errs = validate_submission(payload(services=[svc]), SECTOR_WATER, ASSET_KINDS)
        hits = [e for e in errs if e.code == "asset_contained"]
        assert hits and hits[0].line == 1  # the contained /24

    def test_containment_across_forms_and_versions(self):
        # A range covering a CIDR counts; v4 and v6 never interact.
        svc = self._svc(
            "VS",
            "8.8.0.0-8.9.255.255\n8.8.8.0/24",
            ["8.8.0.0-8.9.255.255", "8.8.8.0/24"],
        )
        assert "asset_contained" in codes(payload(services=[svc]))
        svc = self._svc(
            "VS", "8.8.8.0/24\n2600:1f18::/32", ["8.8.8.0/24", "2600:1f18::/32"]
        )
        assert "asset_contained" not in codes(payload(services=[svc]))

    def test_partial_overlap_rejected(self):
        svc = self._svc(
            "VS",
            "8.8.8.0-8.8.8.100\n8.8.8.50-8.8.8.200",
            ["8.8.8.0-8.8.8.100", "8.8.8.50-8.8.8.200"],
        )
        got = codes(payload(services=[svc]))
        assert "asset_overlap" in got
        assert "asset_contained" not in got
        # Disjoint entries stay clean.
        svc = self._svc("VS", "8.8.8.0/24\n8.8.9.0/24", ["8.8.8.0/24", "8.8.9.0/24"])
        got = codes(payload(services=[svc]))
        assert "asset_overlap" not in got and "asset_contained" not in got
