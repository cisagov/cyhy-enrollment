import { describe, expect, it } from "vitest";

import { formatPhone } from "./phone";

describe("formatPhone", () => {
  it("masks as digits are typed", () => {
    expect(formatPhone("5")).toBe("5");
    expect(formatPhone("555")).toBe("555");
    expect(formatPhone("5555")).toBe("555-5");
    expect(formatPhone("5555550")).toBe("555-555-0");
    expect(formatPhone("5555550100")).toBe("555-555-0100");
  });

  it("strips +1 and leading-1 country codes", () => {
    expect(formatPhone("+1 555-555-0100")).toBe("555-555-0100");
    expect(formatPhone("+1 (555) 555-0100")).toBe("555-555-0100");
    expect(formatPhone("15555550100")).toBe("555-555-0100");
    expect(formatPhone("+15")).toBe("5");
  });

  it("ignores junk and caps at 10 digits", () => {
    expect(formatPhone("555.555.0100 ext 2")).toBe("555-555-0100");
    expect(formatPhone("abc")).toBe("");
  });

  it("does not reinsert a just-deleted dash", () => {
    expect(formatPhone("555-555")).toBe("555-555");
    expect(formatPhone("555-55")).toBe("555-55");
    expect(formatPhone("555")).toBe("555");
  });
});
