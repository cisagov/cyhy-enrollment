// When an authenticating proxy (e.g. oauth2-proxy) fronts the
// deployment, it answers /oauth2/userinfo on this origin with the
// signed-in user's identity. The submitter email is pre-filled from it
// as a convenience, never as a constraint: a hydrated draft's value and
// anything already typed both win, and the field stays editable.
// Deployments without such a proxy (local dev included) fail the fetch
// and the form simply starts empty.

import { draft } from "./enrollment";
import { normalizeEmail } from "./email";

/**
 * Fetch the authenticated user's email from the fronting proxy, if any.
 * Resolves to the email, or null when there is no proxy, no session, or
 * no usable address.
 */
export async function fetchAuthenticatedEmail(
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const res = await fetchImpl("/oauth2/userinfo", {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const info: unknown = await res.json();
    if (
      typeof info === "object" &&
      info !== null &&
      "email" in info &&
      typeof (info as { email: unknown }).email === "string" &&
      (info as { email: string }).email !== ""
    )
      return (info as { email: string }).email;
  } catch {
    // No proxy on this origin, or the request failed: nothing to offer.
  }
  return null;
}

/** Pre-fill the submitter email if the field is still untouched. */
export async function prefillSubmitterEmail(
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const email = await fetchAuthenticatedEmail(fetchImpl);
  if (email !== null && draft.submitter.email === "")
    draft.submitter.email = normalizeEmail(email);
}
