// Mirrors api/tests/test_validation.py parser cases: both sides must
// normalize identically or the server rejects with asset_entries_mismatch.
import { describe, expect, it } from 'vitest'

import {
  parseAssets,
  tokenizeAssets,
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

  it('normalizes IPv6 like Python ipaddress (shared vectors)', () => {
    expect(parseVsEntry('2600:1f18::/32')).toBe('2600:1f18::/32')
    expect(parseVsEntry('2606:4700::1111')).toBe('2606:4700::1111/128')
    expect(parseVsEntry('2606:4700:0:0:0:0:0:1111')).toBe('2606:4700::1111/128')
    expect(parseVsEntry('2606:4700::AAAA')).toBe('2606:4700::aaaa/128')
    expect(parseVsEntry('2606:4700::1 - 2606:4700::ff')).toBe(
      '2606:4700::1-2606:4700::ff',
    )
    // RFC 5952 compression: longest zero run wins, leftmost on ties.
    expect(parseVsEntry('2600:0:0:2:0:0:0:4')).toBe('2600:0:0:2::4/128')
    expect(parseVsEntry('2600:0:0:2:0:0:3:4')).toBe('2600::2:0:0:3:4/128')
  })

  it.each([
    '10.0.0.0/8', '127.0.0.1', '198.51.100.1', '8.8.8.1/24',
    '8.8.8.8/33', '1.1.1.9-1.1.1.1', 'bogus',
    'fe80::1', 'fc00::1', '2001:db8::1', '::1', 'ff02::1',
    '::ffff:8.8.8.8', '2600:1f18::1/32', '2606:4700::1/129',
    '2606:4700::1-8.8.8.8', '1:::2',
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

  it('punycodes IDN hosts like the server (shared vectors)', () => {
    expect(parseWasEntry('https://mötorhead.net')).toBe(
      'https://xn--mtorhead-n4a.net',
    )
    expect(parseWasEntry('https://MÖTORHEAD.net:8443/Path?q=1')).toBe(
      'https://xn--mtorhead-n4a.net:8443/Path?q=1',
    )
    expect(parseWasEntry('https://straße.de')).toBe('https://xn--strae-oqa.de')
  })

  it.each([
    'portal.agency.gov', 'ftp://portal.agency.gov',
    'https://8.8.8.8/', 'https://nodots/',
    'https://user:pw@agency.gov/', 'https://a.gov:abc/',
  ])('rejects %s', (bad) => {
    expect(() => parseWasEntry(bad)).toThrow()
  })
})

describe('DS parser', () => {
  it('lowercases', () => {
    expect(parseDsEntry('Mail.Agency.GOV')).toBe('mail.agency.gov')
  })

  it('punycodes IDN domains like the server (shared vectors)', () => {
    expect(parseDsEntry('mötorhead.net')).toBe('xn--mtorhead-n4a.net')
    expect(parseDsEntry('MÖTORHEAD.NET')).toBe('xn--mtorhead-n4a.net')
    expect(parseDsEntry('straße.de')).toBe('xn--strae-oqa.de')
  })

  it.each([
    'https://agency.gov', 'http.agency', 'agency.gov/path',
    'agency.gov:443', 'agency gov', 'localhost',
    '💩.la', // IDNA 2008 disallows emoji; the URL API alone would accept
  ])('rejects %s', (bad) => {
    expect(() => parseDsEntry(bad)).toThrow()
  })
})

describe('parseAssets', () => {
  it('tells users to unwrap IPv4-mapped addresses', () => {
    expect(parseAssets('ip', '::ffff:8.8.8.8').errors).toEqual([
      {
        line: 1,
        message:
          '"::ffff:8.8.8.8": IPv4-mapped address; enter the IPv4 address directly (8.8.8.8)',
      },
    ])
  })

  it('splits on commas and newlines and reports 1-based lines', () => {
    const { entries, errors } = parseAssets('ip', '8.8.8.0/24, bogus\n10.0.0.1')
    expect(entries).toEqual(['8.8.8.0/24'])
    expect(errors.map((e) => e.line)).toEqual([2, 3])
  })
})

describe('label lookups', () => {
  it('maps ids to display labels', async () => {
    const c = await import('./constants')
    expect(c.segmentLabelOf('PRIVATE')).toBe('Private Sector')
    expect(c.employeeSizeLabelOf('1000-4999')).toBe('1,000-4,999')
    expect(c.sectorLabelOf('commercial-facilities')).toBe('Commercial Facilities')
    expect(c.sectorLabelOf('unknown-id')).toBe('unknown-id')
    expect(c.passwordDeliveryLabelOf('distribution_email')).toBe('Distribution email')
    expect(c.serviceLabelOf('VS')).toBe('Vulnerability Scanning')
  })
})

describe('tokenizeAssets', () => {
  it('reports character ranges that point at the trimmed tokens', () => {
    const text = '8.8.8.0/24,  bogus\n 1.1.1.1'
    const toks = tokenizeAssets('ip', text)
    expect(toks.map((t) => text.slice(t.from, t.to))).toEqual([
      '8.8.8.0/24', 'bogus', '1.1.1.1',
    ])
    expect(toks.map((t) => t.line)).toEqual([1, 1, 2])
    expect(toks[0].value).toBe('8.8.8.0/24')
    expect(toks[1].error).toContain('not a valid IP')
    expect(toks[2].value).toBe('1.1.1.1/32')
  })

  it('backs parseAssets with identical results', () => {
    const { entries, errors } = parseAssets('ip', '8.8.8.0/24, bogus\n10.0.0.1')
    expect(entries).toEqual(['8.8.8.0/24'])
    expect(errors.map((e) => e.line)).toEqual([2, 3])
  })
})

describe('v4AddressCount', () => {
  it('counts CIDRs, ranges, and singles; null for IPv6', async () => {
    const { v4AddressCount } = await import('./assetValidation')
    expect(v4AddressCount('8.8.8.0/24')).toBe(256)
    expect(v4AddressCount('1.1.1.1/32')).toBe(1)
    expect(v4AddressCount('1.1.1.1-1.1.1.9')).toBe(9)
    expect(v4AddressCount('8.0.0.0/8')).toBe(16777216)
    expect(v4AddressCount('2600:1f18::/32')).toBeNull()
  })
})
