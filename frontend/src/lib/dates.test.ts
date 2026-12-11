import { describe, expect, it } from 'vitest'

import { setLocale } from '../i18n'
import { displayDate, longDate } from './dates'

describe('date display', () => {
  it('formats the locale long form in UTC (no off-by-one)', () => {
    setLocale('en')
    expect(longDate('2026-12-25')).toBe('December 25, 2026')
    setLocale('es')
    expect(longDate('2026-12-25')).toBe('25 de diciembre de 2026')
    setLocale('en')
  })

  it('shows ISO first with the long form parenthesized', () => {
    expect(displayDate('2026-12-25')).toBe('2026-12-25 (December 25, 2026)')
  })

  it('passes junk and empties through', () => {
    expect(longDate('not-a-date')).toBe('not-a-date')
    expect(displayDate('')).toBe('')
  })
})
