// OIDC email pre-fill: fill only an untouched field, stay silent when
// no authenticating proxy fronts the deployment.
import { beforeEach, describe, expect, it } from "vitest";

import { draft, resetDraft } from "./enrollment";
import { prefillSubmitterEmail } from "./identity";

const userinfoResponse = (body: unknown, ok = true) =>
  (() =>
    Promise.resolve({
      ok,
      json: () => Promise.resolve(body),
    } as Response)) as typeof fetch;

describe("prefillSubmitterEmail", () => {
  beforeEach(() => resetDraft());

  it("fills an empty submitter email from the proxy", async () => {
    await prefillSubmitterEmail(userinfoResponse({ email: "poc@example.gov" }));
    expect(draft.submitter.email).toBe("poc@example.gov");
  });

  it("normalizes the address like typed input", async () => {
    await prefillSubmitterEmail(userinfoResponse({ email: "poc@EXAMPLE.GOV" }));
    expect(draft.submitter.email).toBe("poc@example.gov");
  });

  it("never overwrites a hydrated or typed value", async () => {
    draft.submitter.email = "typed@example.gov";
    await prefillSubmitterEmail(userinfoResponse({ email: "poc@example.gov" }));
    expect(draft.submitter.email).toBe("typed@example.gov");
  });

  it("leaves the field empty on a non-OK response", async () => {
    await prefillSubmitterEmail(userinfoResponse({}, false));
    expect(draft.submitter.email).toBe("");
  });

  it("leaves the field empty when the fetch rejects (no proxy)", async () => {
    await prefillSubmitterEmail((() =>
      Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch);
    expect(draft.submitter.email).toBe("");
  });

  it("ignores a body without a usable email", async () => {
    await prefillSubmitterEmail(userinfoResponse({ user: "someone" }));
    expect(draft.submitter.email).toBe("");
  });
});
