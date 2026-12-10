// Mirrors api/tests/test_validation.py parser cases: both sides must
// normalize identically or the server rejects with asset_entries_mismatch.
import { describe, expect, it } from 'vitest'

import {
  parseAssets,
  parseDsEntry,
  parseVsEntry,
  parseWasEntry,
} from './assetValidation'

describe('VS parser', () => {
  it('normalizes CIDR, single, and range like the server', () => {
    expect(parseVsEntry('8.8.8.0/24')).toBe('8.8.8.0/24')
    expect(parseVsEntry('1.1.1.1')).toBe('1.1.1.1/32')
    expect(parseVsEntry('1.1.1.1 - 1.1.1.9')).toBe('1.1.1.1-1.1.1.9')
  })

  it.each([
    '10.0.0.0/8', '127.0.0.1', '198.51.100.1', '8.8.8.1/24',
    '8.8.8.8/33', '2001:db8::1', '1.1.1.9-1.1.1.1', 'bogus',
  ])('rejects %s', (bad) => {
    expect(() => parseVsEntry(bad)).toThrow()
  })
})

describe('WAS parser', () => {
  it('lowercases scheme and authority only', () => {
    expect(parseWasEntry('HTTPS://Portal.Agency.GOV/Path')).toBe(
      'https://portal.agency.gov/Path',
    )
  })

  it.each([
    'portal.agency.gov', 'ftp://portal.agency.gov',
    'https://8.8.8.8/', 'https://nodots/',
  ])('rejects %s', (bad) => {
    expect(() => parseWasEntry(bad)).toThrow()
  })
})

describe('DS parser', () => {
  it('lowercases', () => {
    expect(parseDsEntry('Mail.Agency.GOV')).toBe('mail.agency.gov')
  })

  it.each([
    'https://agency.gov', 'http.agency', 'agency.gov/path',
    'agency.gov:443', 'agency gov', 'localhost',
  ])('rejects %s', (bad) => {
    expect(() => parseDsEntry(bad)).toThrow()
  })
})

describe('parseAssets', () => {
  it('splits on commas and newlines and reports 1-based lines', () => {
    const { entries, errors } = parseAssets('ipv4', '8.8.8.0/24, bogus\n10.0.0.1')
    expect(entries).toEqual(['8.8.8.0/24'])
    expect(errors.map((e) => e.line)).toEqual([2, 3])
  })
})
