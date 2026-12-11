import { createI18n } from 'vue-i18n'

import en from './locales/en.json'

// Single source of truth for all UI text. Adding a locale = adding a
// catalog file here; stored data stays language-neutral ids throughout.
export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en },
})

/** t/te usable outside component setup (validators, label lookups). */
export const t = i18n.global.t
export const te = i18n.global.te
