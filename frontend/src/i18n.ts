import { createI18n } from "vue-i18n";

import en from "./locales/en.json";
import eo from "./locales/eo.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import zh from "./locales/zh.json";

// Single source of truth for all UI text. The non-English catalogs are
// full translations pending QA and legal review (attestation and
// acceptance letter especially -- official text comes from CISA/OCC).
// Sorted by ISO 639-1 code: script-neutral (endonym order is undefined
// across scripts) and stable as locales are added. en sorts first, which
// doubles as "default on top".
export const LOCALES = ["en", "eo", "es", "fr", "zh"] as const;
export type Locale = (typeof LOCALES)[number];

/** Each language's name in itself (what its own speakers search for). */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  zh: "简体中文",
  eo: "Esperanto",
};

const STORAGE_KEY = "cyhy-locale";

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (LOCALES as readonly string[]).includes(saved))
      return saved as Locale;
  } catch {
    // Storage unavailable (private mode, etc.): fall through.
  }
  const lang = navigator.language?.toLowerCase() ?? "";
  return LOCALES.find((l) => lang.startsWith(l)) ?? "en";
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: typeof window === "undefined" ? "en" : initialLocale(),
  fallbackLocale: "en",
  messages: { en, es, fr, zh, eo },
});

/** t/te usable outside component setup (validators, label lookups). */
export const t = i18n.global.t;
export const te = i18n.global.te;

/** Current locale as a plain value (recorded as signedLocale on submit). */
export function currentLocale(): Locale {
  return i18n.global.locale.value as Locale;
}

/** Switch locale; persists and updates document lang/title/description. */
export function setLocale(locale: Locale) {
  i18n.global.locale.value = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Non-fatal: preference just will not persist.
  }
  applyLocaleToDocument();
}

/** Reflect the active locale into <html lang>, title, and description. */
export function applyLocaleToDocument() {
  if (typeof document === "undefined") return; // tests / non-DOM contexts
  document.documentElement.lang = currentLocale();
  document.title = t("app.htmlTitle");
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", t("app.metaDesc"));
}
