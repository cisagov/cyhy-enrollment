// Client-side mirror of the server's asset parsers (api/.../validation.py).
// Normalization must produce byte-identical output to the server or the
// server rejects with asset_entries_mismatch. The server is authoritative;
// this exists so "Verify Format" works without a round trip.

export type AssetKind = 'ipv4' | 'url' | 'domain'

export interface LineError {
  line: number // 1-based, matching the server's problem+json
  message: string
}

export interface ParseResult {
  entries: string[]
  errors: LineError[]
}

/** Split on newlines and commas, dropping empties (mirrors split_raw). */
export function splitRaw(rawText: string): string[] {
  return rawText
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

const DOMAIN_RE =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

function parseIpv4(s: string): number | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return null
  const octets = m.slice(1).map(Number)
  if (octets.some((o) => o > 255)) return null
  return ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0
}

// Not globally routable (approximation of Python's `not is_global`; the
// server has the authoritative list).
const NON_GLOBAL: Array<[number, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4],
  ['240.0.0.0', 4],
].map(([net, bits]) => [parseIpv4(net as string)!, bits as number])

function isPublic(addr: number): boolean {
  return !NON_GLOBAL.some(([net, bits]) => ((addr ^ net) >>> (32 - bits)) === 0)
}

function ipToString(addr: number): string {
  return [24, 16, 8, 0].map((sh) => (addr >>> sh) & 255).join('.')
}

/** VS: IPv4 CIDR, dash range, or single address; public space only. */
export function parseVsEntry(entry: string): string {
  if (entry.includes('-')) {
    const [startS, endS] = entry.split('-', 2).map((s) => s.trim())
    const start = parseIpv4(startS ?? '')
    const end = parseIpv4(endS ?? '')
    if (start === null || end === null)
      throw new Error('not a valid IPv4 range (start-end)')
    if (start > end) throw new Error('range start is greater than range end')
    if (!isPublic(start) || !isPublic(end))
      throw new Error('range includes non-public address space')
    return `${ipToString(start)}-${ipToString(end)}`
  }
  let addrS = entry
  let prefix = 32
  if (entry.includes('/')) {
    const [a, p] = entry.split('/', 2)
    addrS = a ?? ''
    prefix = Number(p)
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32)
      throw new Error('invalid CIDR prefix length')
  }
  const addr = parseIpv4(addrS)
  if (addr === null) throw new Error('not a valid IPv4 address or CIDR')
  const hostMask = prefix === 32 ? 0 : (2 ** (32 - prefix) - 1)
  if ((addr & hostMask) >>> 0 !== 0) throw new Error('CIDR has host bits set')
  if (!isPublic(addr)) throw new Error('non-public address space')
  return `${ipToString(addr)}/${prefix}`
}

/** WAS: absolute http(s) URL with a DNS-name host (not an IP). */
export function parseWasEntry(entry: string): string {
  const m = entry.match(/^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]+)(.*)$/)
  if (!m || !['http', 'https'].includes(m[1].toLowerCase()))
    throw new Error('URL must start with http:// or https://')
  const authority = m[2].toLowerCase()
  const host = authority.replace(/^.*@/, '').replace(/:\d+$/, '')
  if (parseIpv4(host) !== null)
    throw new Error('URL host must be a DNS name, not an IP address')
  if (!DOMAIN_RE.test(host)) throw new Error('URL host is not a valid DNS name')
  return `${m[1].toLowerCase()}://${authority}${m[3]}`
}

/** DS: bare domain, no scheme, path, port, or whitespace. */
export function parseDsEntry(entry: string): string {
  if (entry.includes('://') || entry.toLowerCase().startsWith('http'))
    throw new Error('enter the bare domain without http(s)://')
  if (/[/:]/.test(entry) || /\s/.test(entry))
    throw new Error('domain must not contain a path, port, or spaces')
  const lowered = entry.toLowerCase()
  if (!DOMAIN_RE.test(lowered))
    throw new Error('not a valid domain name (expected e.g. agency.gov)')
  return lowered
}

const PARSERS: Record<AssetKind, (e: string) => string> = {
  ipv4: parseVsEntry,
  url: parseWasEntry,
  domain: parseDsEntry,
}

/** The client-side "Verify Format": parse rawText into normalized entries. */
export function parseAssets(kind: AssetKind, rawText: string): ParseResult {
  const entries: string[] = []
  const errors: LineError[] = []
  splitRaw(rawText).forEach((item, i) => {
    try {
      entries.push(PARSERS[kind](item))
    } catch (e) {
      errors.push({ line: i + 1, message: `"${item}": ${(e as Error).message}` })
    }
  })
  return { entries, errors }
}
