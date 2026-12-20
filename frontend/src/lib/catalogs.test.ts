// Every message in every catalog must COMPILE: vue-i18n parses messages
// lazily at render, so a stray special character (@ linked-message, |
// plural, unbalanced braces) becomes a runtime crash the build cannot
// catch. This sweep calls t() on every leaf key in every locale.
import { describe, expect, it } from "vitest";

import { LOCALES, i18n, t } from "../i18n";
import en from "../locales/en.json";

function leafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = `${prefix}${k}`;
    if (Array.isArray(v)) return v.map((_, i) => `${key}.${i}`);
    if (typeof v === "object" && v !== null)
      return leafKeys(v as Record<string, unknown>, `${key}.`);
    return [key];
  });
}

describe("message catalogs", () => {
  const keys = leafKeys(en);

  it.each(LOCALES.map((l) => [l] as const))(
    "every %s message compiles",
    (locale) => {
      const prev = i18n.global.locale.value;
      i18n.global.locale.value = locale;
      try {
        for (const key of keys) {
          expect(() => t(key), `${locale}:${key}`).not.toThrow();
        }
      } finally {
        i18n.global.locale.value = prev;
      }
    },
  );
});
