// Client-side mirror of the server's asset parsers (api/.../validation.py).
// Normalization must produce byte-identical output to the server or the
// server rejects with asset_entries_mismatch. The server is authoritative;
// this exists so "Verify Format" works without a round trip.

import cdnRanges from "./cdnRanges.json";

export type AssetKind = "ip" | "url" | "domain";

export interface LineError {
  line: number; // 1-based, matching the server's problem+json
  message: string;
}

export interface ParseResult {
  entries: string[];
  errors: LineError[];
}

/** Split on newlines and commas, dropping empties (mirrors split_raw). */
export function splitRaw(rawText: string): string[] {
  return rawText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const DOMAIN_RE =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function parseIpv4(s: string): number | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  // CPython rejects leading-zero octets (ambiguous octal); parity.
  if (m.slice(1).some((o) => o.length > 1 && o.startsWith("0"))) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some((o) => o > 255)) return null;
  return (
    ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0
  );
}

function parseIpv6(s: string): bigint | null {
  if (!/^[0-9a-fA-F:.]+$/.test(s)) return null;
  const halves = s.split("::");
  if (halves.length > 2) return null;

  const sideGroups = (
    side: string,
    v4AllowedAtEnd: boolean,
  ): number[] | null => {
    if (side === "") return [];
    const out: number[] = [];
    const parts = side.split(":");
    for (const [i, g] of parts.entries()) {
      if (g.includes(".")) {
        // Embedded IPv4 (e.g. ::ffff:8.8.8.8): final group only.
        if (!v4AllowedAtEnd || i !== parts.length - 1) return null;
        const v4 = parseIpv4(g);
        if (v4 === null) return null;
        out.push(v4 >>> 16, v4 & 0xffff);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
        out.push(parseInt(g, 16));
      }
    }
    return out;
  };

  const left = sideGroups(halves[0], halves.length === 1);
  const right = halves.length === 2 ? sideGroups(halves[1], true) : [];
  if (left === null || right === null) return null;
  let groups: number[];
  if (halves.length === 2) {
    if (left.length + right.length > 7) return null;
    groups = [
      ...left,
      ...Array(8 - left.length - right.length).fill(0),
      ...right,
    ];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(g), 0n);
}

/** RFC 5952 canonical form, matching CPython's str(IPv6Address). */
function ipv6ToString(v: bigint): string {
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--)
    groups.push(Number((v >> BigInt(i * 16)) & 0xffffn));
  // Longest zero run of length >= 2; leftmost wins ties (CPython behavior).
  let best = -1;
  let bestLen = 1;
  let cur = -1;
  let curLen = 0;
  for (let i = 0; i <= 8; i++) {
    if (i < 8 && groups[i] === 0) {
      if (cur < 0) cur = i;
      curLen++;
    } else {
      if (curLen > bestLen) {
        best = cur;
        bestLen = curLen;
      }
      cur = -1;
      curLen = 0;
    }
  }
  const hex = (g: number) => g.toString(16);
  if (best < 0) return groups.map(hex).join(":");
  return `${groups.slice(0, best).map(hex).join(":")}::${groups
    .slice(best + bestLen)
    .map(hex)
    .join(":")}`;
}

type Ip = { version: 4; v4: number } | { version: 6; v6: bigint };

function parseIp(s: string): Ip | null {
  if (s.includes(":")) {
    const v6 = parseIpv6(s);
    return v6 === null ? null : { version: 6, v6 };
  }
  const v4 = parseIpv4(s);
  return v4 === null ? null : { version: 4, v4 };
}

function ipValue(ip: Ip): bigint {
  return ip.version === 4 ? BigInt(ip.v4) : ip.v6;
}

function ipToString(ip: Ip): string {
  if (ip.version === 6) return ipv6ToString(ip.v6);
  return [24, 16, 8, 0].map((sh) => (ip.v4 >>> sh) & 255).join(".");
}

// Not globally routable (approximation of the server's authoritative
// `is_global and not is_multicast` check from Python's ipaddress).
const NON_GLOBAL_V4: Array<[number, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
].map(([net, bits]) => [parseIpv4(net as string)!, bits as number]);

const NON_GLOBAL_V6: Array<[bigint, number]> = (
  [
    ["::", 127], // unspecified + loopback
    ["::ffff:0.0.0.0", 96], // IPv4-mapped: enter the IPv4 directly
    ["100::", 64], // discard-only
    ["2001::", 32], // Teredo
    ["2001:db8::", 32], // documentation
    ["3fff::", 20], // documentation (RFC 9637)
    ["2002::", 16], // 6to4
    ["fc00::", 7], // unique-local
    ["fe80::", 10], // link-local
    ["ff00::", 8], // multicast
  ] as Array<[string, number]>
).map(([net, bits]) => [parseIpv6(net)!, bits]);

function rejectV4Mapped(ip: Ip): void {
  // ::ffff:8.8.8.8 is public space, just written wrong; say so instead
  // of the misleading "non-public" error (mirrors _reject_v4_mapped).
  if (ip.version === 6 && ip.v6 >> 32n === 0xffffn) {
    const v4 = Number(ip.v6 & 0xffffffffn);
    const dotted = [24, 16, 8, 0].map((sh) => (v4 >>> sh) & 255).join(".");
    throw new Error(
      `IPv4-mapped address; enter the IPv4 address directly (${dotted})`,
    );
  }
}

function isPublic(ip: Ip): boolean {
  if (ip.version === 4)
    return !NON_GLOBAL_V4.some(
      ([net, bits]) => (ip.v4 ^ net) >>> (32 - bits) === 0,
    );
  return !NON_GLOBAL_V6.some(
    ([net, bits]) => (ip.v6 ^ net) >> BigInt(128 - bits) === 0n,
  );
}

/** VS: IPv4/IPv6 CIDR, dash range, or single address; public space only. */
export function parseVsEntry(entry: string): string {
  if (entry.includes("-")) {
    // IPv6 never contains "-", so splitting on the first dash is safe.
    const dash = entry.indexOf("-");
    const start = parseIp(entry.slice(0, dash).trim());
    const end = parseIp(entry.slice(dash + 1).trim());
    if (start === null || end === null)
      throw new Error("not a valid IP range (start-end)");
    rejectV4Mapped(start);
    rejectV4Mapped(end);
    if (start.version !== end.version)
      throw new Error("range endpoints must be the same IP version");
    if (ipValue(start) > ipValue(end))
      throw new Error("range start is greater than range end");
    if (!isPublic(start) || !isPublic(end))
      throw new Error("range includes non-public address space");
    return `${ipToString(start)}-${ipToString(end)}`;
  }
  let addrS = entry;
  let prefixS: string | null = null;
  if (entry.includes("/")) {
    const slash = entry.indexOf("/");
    addrS = entry.slice(0, slash);
    prefixS = entry.slice(slash + 1);
  }
  const addr = parseIp(addrS);
  if (addr === null) throw new Error("not a valid IP address or CIDR");
  const maxPrefix = addr.version === 4 ? 32 : 128;
  let prefix = maxPrefix;
  if (prefixS !== null) {
    prefix = /^\d+$/.test(prefixS) ? Number(prefixS) : -1;
    if (prefix < 0 || prefix > maxPrefix)
      throw new Error("invalid CIDR prefix length");
  }
  const hostMask = (1n << BigInt(maxPrefix - prefix)) - 1n;
  if ((ipValue(addr) & hostMask) !== 0n)
    throw new Error("CIDR has host bits set");
  rejectV4Mapped(addr);
  if (!isPublic(addr)) throw new Error("non-public address space");
  return `${ipToString(addr)}/${prefix}`;
}

// IDNA 2008 approximation for characters allowed in non-ASCII labels.
// The platform URL API implements UTS-46 and happily punycodes labels that
// IDNA 2008 forbids (emoji, symbols); the server (Python idna package,
// IDNA 2008) rejects those. This pre-check closes most of that gap
// client-side; the server stays authoritative for the remainder.
const IDN_LABEL_RE = /^[\p{L}\p{M}\p{N}-]+$/u;

/** Lowercase + punycode a bare host via the platform URL API (UTS-46). */
function punycodeHost(host: string): string {
  // The URL API percent-DECODES hosts (a%41.org -> aa.org); Python's
  // urlsplit/idna reject them. Reject before the URL API can "help".
  if (host.includes("%")) throw new Error("invalid-idn");
  if (/[^\x00-\x7F]/.test(host))
    for (const label of host.split("."))
      if (/[^\x00-\x7F]/.test(label) && !IDN_LABEL_RE.test(label))
        throw new Error("invalid-idn");
  let parsed: URL;
  try {
    parsed = new URL(`http://${host.toLowerCase()}`);
  } catch {
    throw new Error("invalid-idn");
  }
  // The URL API must only have encoded the host, not reinterpreted it.
  if (parsed.pathname !== "/" || parsed.port !== "" || parsed.username !== "")
    throw new Error("invalid-idn");
  return parsed.hostname;
}

/** WAS: absolute http(s) URL with a DNS-name host (not an IP). */
export function parseWasEntry(entry: string): string {
  const m = entry.match(/^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)(.*)$/);
  if (!m || !["http", "https"].includes(m[1].toLowerCase()))
    throw new Error("URL must start with http:// or https://");
  const authority = m[2];
  if (authority.includes("@"))
    throw new Error("URL must not include credentials");
  if (authority.startsWith("["))
    throw new Error("URL host must be a DNS name, not an IP address");
  let rawHost = authority;
  let port: string | null = null;
  const colon = authority.lastIndexOf(":");
  if (colon !== -1) {
    rawHost = authority.slice(0, colon);
    const rawPort = authority.slice(colon + 1);
    if (rawPort !== "") {
      // Mirrors Python urlsplit().port: digits only, 0-65535, leading
      // zeros dropped; a bare trailing colon is dropped entirely.
      if (!/^\d+$/.test(rawPort) || Number(rawPort) > 65535)
        throw new Error("URL port is not valid");
      port = String(Number(rawPort));
    }
  }
  if (parseIpv4(rawHost) !== null)
    throw new Error("URL host must be a DNS name, not an IP address");
  let host: string;
  try {
    host = punycodeHost(rawHost);
  } catch {
    throw new Error("URL host is not a valid DNS name");
  }
  if (!DOMAIN_RE.test(host))
    throw new Error("URL host is not a valid DNS name");
  const netloc = port === null ? host : `${host}:${port}`;
  return `${m[1].toLowerCase()}://${netloc}${m[3]}`;
}

/** DS: bare domain, no scheme, path, port, or whitespace. */
export function parseDsEntry(entry: string): string {
  if (entry.includes("://") || entry.toLowerCase().startsWith("http"))
    throw new Error("enter the bare domain without http(s)://");
  if (/[/:]/.test(entry) || /\s/.test(entry))
    throw new Error("domain must not contain a path, port, or spaces");
  let ascii: string;
  try {
    ascii = punycodeHost(entry);
  } catch {
    throw new Error("not a valid domain name (expected e.g. agency.gov)");
  }
  if (!DOMAIN_RE.test(ascii))
    throw new Error("not a valid domain name (expected e.g. agency.gov)");
  return ascii;
}

const PARSERS: Record<AssetKind, (e: string) => string> = {
  ip: parseVsEntry,
  url: parseWasEntry,
  domain: parseDsEntry,
};

/**
 * Address count for a NORMALIZED v4 value (CIDR, range, or /32); null for
 * IPv6, whose counts are astronomically large and operationally
 * meaningless to sum.
 */
export function v4AddressCount(value: string): number | null {
  if (value.includes(":")) return null;
  if (value.includes("-")) {
    const [a, b] = value.split("-");
    return (parseIpv4(b)! >>> 0) - (parseIpv4(a)! >>> 0) + 1;
  }
  const prefix = Number(value.split("/")[1]);
  return 2 ** (32 - prefix);
}

// ---------------------------------------------------------------------------
// "Merge overlapping entries": a meaning-preserving repair plan for VS
// text. The address set before and after is IDENTICAL -- only how it is
// written changes -- and unparseable lines are never touched. Emits the
// most compact familiar form per merged region: a single address, an
// exact CIDR when aligned, otherwise a range. (If the scanning backend
// standardizes on collapsed CIDRs instead, only _formatRegion changes.)
// ---------------------------------------------------------------------------

export interface MergePlan {
  /** Non-overlapping text edits; apply as ONE editor transaction. */
  changes: Array<{ from: number; to: number; insert: string }>;
  mergedCount: number; // entries consumed
  resultCount: number; // entries they become
}

function bigintToIp(version: 4 | 6, v: bigint): string {
  if (version === 6) return ipv6ToString(v);
  const n = Number(v);
  return [24, 16, 8, 0].map((sh) => (n >>> sh) & 255).join(".");
}

function formatRegion(version: 4 | 6, start: bigint, end: bigint): string {
  if (start === end) return bigintToIp(version, start);
  const size = end - start + 1n;
  const aligned = (size & (size - 1n)) === 0n && start % size === 0n;
  if (aligned) {
    const maxBits = version === 4 ? 32 : 128;
    const prefix = maxBits - (size.toString(2).length - 1);
    return `${bigintToIp(version, start)}/${prefix}`;
  }
  return `${bigintToIp(version, start)}-${bigintToIp(version, end)}`;
}

/**
 * Plan the merge of duplicate/contained/overlapping IP entries. Each
 * connected cluster collapses into its union, written in place of the
 * cluster's first-in-text member; the other members are removed along
 * with their separators. Returns null when there is nothing to merge.
 */
export function planIpMerge(rawText: string): MergePlan | null {
  const tokens = tokenizeAssets("ip", rawText);
  const valid = tokens
    .map((tok, i) => ({
      tok,
      i,
      iv: tok.value !== undefined ? intervalOf(tok.value) : null,
    }))
    .filter(
      (e): e is { tok: AssetToken; i: number; iv: Interval } => e.iv !== null,
    );

  // Cluster connected (touching-by-overlap) intervals per version.
  const sorted = [...valid].sort((a, b) =>
    a.iv.version !== b.iv.version
      ? a.iv.version - b.iv.version
      : a.iv.start < b.iv.start
        ? -1
        : a.iv.start > b.iv.start
          ? 1
          : a.iv.end > b.iv.end
            ? -1
            : a.iv.end < b.iv.end
              ? 1
              : 0,
  );
  const clusters: Array<{ members: typeof valid; end: bigint }> = [];
  for (const e of sorted) {
    const cur = clusters[clusters.length - 1];
    if (
      cur &&
      cur.members[0].iv.version === e.iv.version &&
      e.iv.start <= cur.end
    ) {
      cur.members.push(e);
      if (e.iv.end > cur.end) cur.end = e.iv.end;
    } else {
      clusters.push({ members: [e], end: e.iv.end });
    }
  }

  const changes: MergePlan["changes"] = [];
  let mergedCount = 0;
  let resultCount = 0;
  for (const c of clusters) {
    if (c.members.length < 2) continue;
    mergedCount += c.members.length;
    resultCount += 1;
    const byText = [...c.members].sort((a, b) => a.tok.from - b.tok.from);
    const rep = byText[0];
    changes.push({
      from: rep.tok.from,
      to: rep.tok.to,
      insert: formatRegion(rep.iv.version, c.members[0].iv.start, c.end),
    });
    for (const m of byText.slice(1)) {
      // Swallow the separator run back to the previous token (or the
      // replaced representative), collapsing commas and blank lines.
      const prevEnd = tokens
        .filter((t) => t.to <= m.tok.from)
        .reduce((acc, t) => (t.to > acc ? t.to : acc), 0);
      changes.push({ from: prevEnd, to: m.tok.to, insert: "" });
    }
  }
  if (changes.length === 0) return null;
  changes.sort((a, b) => a.from - b.from);
  return { changes, mergedCount, resultCount };
}

/** One token of asset text, with character offsets into the raw text. */
export interface AssetToken {
  from: number; // char offset of the trimmed token start
  to: number; // char offset past the token end
  line: number; // 1-based text line (newline-based, for display/jump)
  raw: string;
  value?: string; // normalized form when valid
  error?: string; // parser message when invalid
}

/**
 * Tokenize raw asset text with character ranges: the editor's diagnostic
 * source. Same separators as the server (newlines and commas) and the
 * same per-token parsers, so validity and normalization stay in parity.
 */
export function tokenizeAssets(kind: AssetKind, rawText: string): AssetToken[] {
  const tokens: AssetToken[] = [];
  const re = /[^\n,]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawText))) {
    const trimmed = m[0].trim();
    if (!trimmed) continue;
    const from = m.index + (m[0].length - m[0].trimStart().length);
    const to = from + trimmed.length;
    const line = rawText.slice(0, from).split("\n").length;
    try {
      tokens.push({
        from,
        to,
        line,
        raw: trimmed,
        value: PARSERS[kind](trimmed),
      });
    } catch (e) {
      tokens.push({
        from,
        to,
        line,
        raw: trimmed,
        error: (e as Error).message,
      });
    }
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Advisory analysis: non-blocking warnings over VALID tokens. Client-only
// advice -- the server neither computes nor stores warnings, so there is
// no parity constraint. `code` is an i18n key under assetWarnings.*.
// ---------------------------------------------------------------------------

export interface AssetWarning {
  index: number; // index into the token array passed to analyzeAssets
  // 'error' blocks submission (duplicate URLs/domains); warning/info advise.
  severity: "error" | "warning" | "info";
  code: string;
  params: Record<string, string | number>;
}

// RFC 3986 syntax-based normalization for duplicate comparison ONLY (the
// stored value keeps the user's encoding, in parity with the server):
// decode percent-escapes of unreserved characters, uppercase the rest.
function pctNormalize(s: string): string {
  return s.replace(/%([0-9A-Fa-f]{2})/g, (_, hex: string) => {
    const ch = String.fromCharCode(parseInt(hex, 16));
    return /[A-Za-z0-9\-._~]/.test(ch) ? ch : `%${hex.toUpperCase()}`;
  });
}

/**
 * Comparison key for duplicate detection. Mirrors duplicate_key() on the
 * server. URLs: percent-normalized path/query, empty path treated as "/".
 */
export function duplicateKey(kind: AssetKind, value: string): string {
  if (kind !== "url") return value;
  const m = value.match(/^(https?:\/\/[^/?#]*)(.*)$/)!;
  return m[1] + (m[2] === "" ? "/" : pctNormalize(m[2]));
}

interface Interval {
  start: bigint;
  end: bigint;
  version: 4 | 6;
}

/** Interval of a NORMALIZED VS value (CIDR, range, or published CIDR). */
function intervalOf(value: string): Interval {
  if (value.includes("-")) {
    const dash = value.indexOf("-");
    const a = parseIp(value.slice(0, dash))!;
    const b = parseIp(value.slice(dash + 1))!;
    return { start: ipValue(a), end: ipValue(b), version: a.version };
  }
  const slash = value.indexOf("/");
  const ip = parseIp(slash === -1 ? value : value.slice(0, slash))!;
  const max = ip.version === 4 ? 32 : 128;
  const prefix = slash === -1 ? max : Number(value.slice(slash + 1));
  const start = ipValue(ip);
  return {
    start,
    end: start + (1n << BigInt(max - prefix)) - 1n,
    version: ip.version,
  };
}

// Published CDN edge ranges (build-time snapshot; scripts/update-cdn-ranges.mjs).
let cdnCache: Array<{ provider: string; iv: Interval }> | null = null;
function cdnIntervals() {
  if (cdnCache) return cdnCache;
  cdnCache = [];
  for (const [provider, lists] of Object.entries(cdnRanges.providers))
    for (const cidr of [...lists.v4, ...lists.v6])
      cdnCache.push({ provider, iv: intervalOf(cidr) });
  return cdnCache;
}

const HUGE_V4 = 1n << 16n; // more than a /16
const HUGE_V6 = 1n << 80n; // more than a /48

/**
 * Advisory warnings for a token list: duplicates (all kinds), IDN
 * normalization notes (url/domain), and for IPs: very large blocks,
 * CDN edge space, and overlap/containment between entries.
 */
export function analyzeAssets(
  kind: AssetKind,
  tokens: AssetToken[],
): AssetWarning[] {
  const warnings: AssetWarning[] = [];
  const firstSeen = new Map<string, number>();
  const valid: Array<{ index: number; iv: Interval }> = [];

  tokens.forEach((tok, index) => {
    if (tok.value === undefined) return;
    const key = duplicateKey(kind, tok.value);
    const prior = firstSeen.get(key);
    if (prior !== undefined) {
      warnings.push({
        index,
        // Duplicates block for every kind (server: asset_duplicate).
        severity: "error",
        code: "duplicate",
        params: { line: tokens[prior].line },
      });
      return; // a duplicate needs no further analysis
    }
    firstSeen.set(key, index);

    if (kind !== "ip") {
      if (/[^\x00-\x7F]/.test(tok.raw))
        warnings.push({
          index,
          severity: "info",
          code: "idnMapped",
          params: { ascii: tok.value },
        });
      return;
    }

    const iv = intervalOf(tok.value);
    const count = iv.end - iv.start + 1n;
    if (iv.version === 4 && count > HUGE_V4)
      warnings.push({
        index,
        severity: "warning",
        code: "hugeV4",
        params: { n: Number(count).toLocaleString() },
      });
    else if (iv.version === 6 && count > HUGE_V6)
      warnings.push({ index, severity: "warning", code: "hugeV6", params: {} });

    const hit = cdnIntervals().find(
      (c) =>
        c.iv.version === iv.version &&
        c.iv.start <= iv.end &&
        iv.start <= c.iv.end,
    );
    if (hit)
      warnings.push({
        index,
        severity: "warning",
        code: "cdn",
        params: { provider: hit.provider },
      });

    valid.push({ index, iv });
  });

  // Overlap/containment sweep per IP version: sorted by start (end
  // descending on ties, so a container precedes its contents regardless
  // of input order). An entry starting inside the furthest-reaching
  // earlier interval overlaps it. Both full containment and partial
  // overlap block (server: asset_contained / asset_overlap): entries
  // must arrive in the canonical non-overlapping form the scanning
  // backend normalizes to.
  for (const version of [4, 6] as const) {
    const sorted = valid
      .filter((v) => v.iv.version === version)
      .sort((a, b) =>
        a.iv.start < b.iv.start
          ? -1
          : a.iv.start > b.iv.start
            ? 1
            : a.iv.end > b.iv.end
              ? -1
              : a.iv.end < b.iv.end
                ? 1
                : 0,
      );
    let active: { index: number; iv: Interval } | null = null;
    for (const cur of sorted) {
      if (active && cur.iv.start <= active.iv.end) {
        warnings.push({
          index: cur.index,
          severity: "error",
          code: cur.iv.end <= active.iv.end ? "containedIn" : "overlaps",
          params: {
            value: tokens[active.index].value!,
            line: tokens[active.index].line,
          },
        });
      }
      if (!active || cur.iv.end > active.iv.end) active = cur;
    }
  }

  return warnings.sort((a, b) => a.index - b.index);
}

/**
 * The authoritative client parse: normalized entries plus per-token
 * errors ("line" here is the 1-based token index, matching the server's
 * split_raw semantics). Built on the tokenizer.
 */
export function parseAssets(kind: AssetKind, rawText: string): ParseResult {
  const entries: string[] = [];
  const errors: LineError[] = [];
  tokenizeAssets(kind, rawText).forEach((tok, i) => {
    if (tok.error !== undefined)
      errors.push({ line: i + 1, message: `"${tok.raw}": ${tok.error}` });
    else entries.push(tok.value!);
  });
  return { entries, errors };
}
