// Email input normalization: punycode an IDN domain (via the platform
// URL API, same as asset domains) so the browser's ASCII-only
// type="email" constraint validation passes and the stored form matches
// the server's ascii_email normalization. A non-ASCII mailbox name has
// no ASCII form; it is left untouched here and rejected by validation.

export function normalizeEmail(value: string): string {
  const trimmed = value.trim();
  const at = trimmed.lastIndexOf("@");
  if (at < 1 || at === trimmed.length - 1) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (/^[!-~]+$/.test(domain)) return `${local}@${domain.toLowerCase()}`;
  try {
    const host = new URL(`http://${domain}`).hostname;
    if (/^[a-z0-9.-]+$/.test(host)) return `${local}@${host}`;
  } catch {
    // Unparseable domain: return as typed; validation reports it.
  }
  return trimmed;
}
