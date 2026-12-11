// Date display: ISO (what is stored and submitted) first, with the
// locale's long form in parentheses via Intl. The native date input's own
// display format is browser-controlled and not ours to change.

import { currentLocale } from '../i18n'

/** Locale long form of an ISO date, e.g. "25 de diciembre de 2026". */
export function longDate(iso: string): string {
  // ISO dates parse as UTC midnight; format in UTC or negative-offset
  // timezones would display the previous day.
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(d)
}

/** "2026-12-25 (December 25, 2026)" in the active locale. */
export function displayDate(iso: string): string {
  if (!iso) return iso
  return `${iso} (${longDate(iso)})`
}
