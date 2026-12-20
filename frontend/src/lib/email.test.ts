import { describe, expect, it } from "vitest";

import { normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("punycodes IDN domains like the server (shared vectors)", () => {
    expect(normalizeEmail("lemmy@mötorhead.net")).toBe(
      "lemmy@xn--mtorhead-n4a.net",
    );
    expect(normalizeEmail("lemmy@MÖTORHEAD.NET")).toBe(
      "lemmy@xn--mtorhead-n4a.net",
    );
  });

  it("lowercases ASCII domains, preserves the mailbox name", () => {
    expect(normalizeEmail("  Pat.Doe@Example.ORG ")).toBe(
      "Pat.Doe@example.org",
    );
  });

  it("leaves a non-ASCII mailbox name for validation to reject", () => {
    expect(normalizeEmail("lëmmy@mötorhead.net")).toBe(
      "lëmmy@xn--mtorhead-n4a.net",
    );
  });

  it("passes junk through untouched", () => {
    expect(normalizeEmail("not-an-email")).toBe("not-an-email");
    expect(normalizeEmail("a@")).toBe("a@");
  });
});
