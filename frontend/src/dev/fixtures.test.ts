// The fixture generators drive demos; if they drift from the real
// validators, demos break in front of an audience. These tests pin them
// to the same stepValidators the wizard uses. Randomized fixtures are
// exercised across many draws.

import { beforeEach, describe, expect, it } from 'vitest'

import { parseAssets } from '../lib/assetValidation'
import {
  buildSubmission,
  draft,
  resetDraft,
  stepValidators,
} from '../lib/enrollment'
import { fillAssetErrors, fillHuge, fillValid } from './fixtures'

const allErrors = () => stepValidators.flatMap((v) => v())

beforeEach(() => resetDraft())

describe('fillValid', () => {
  it('passes every step validator across random draws', () => {
    for (let i = 0; i < 50; i++) {
      resetDraft()
      fillValid()
      expect(allErrors()).toEqual([])
    }
  })

  it('passes with all services selected (DS eligibility honored)', () => {
    for (let i = 0; i < 50; i++) {
      resetDraft()
      fillValid({ services: ['VS', 'WAS', 'DS'] })
      expect(allErrors()).toEqual([])
      expect(draft.selectedServices).toEqual(['VS', 'WAS', 'DS'])
    }
  })

  it('produces a buildable submission', () => {
    fillValid()
    const body = buildSubmission('00000000-0000-4000-8000-000000000000')
    expect(body.services.length).toBeGreaterThan(0)
    for (const s of body.services)
      expect(s.assets.entries.length).toBeGreaterThan(0)
    expect(body.signature.method).toBe('typed')
  })
})

describe('fillAssetErrors', () => {
  it('selects all services and salts each with parse errors', () => {
    fillAssetErrors()
    expect(draft.selectedServices).toEqual(['VS', 'WAS', 'DS'])
    const vs = parseAssets('ip', draft.details['VS'].assetsRaw)
    expect(vs.errors.length).toBeGreaterThanOrEqual(5)
    expect(vs.entries.length).toBeGreaterThanOrEqual(2)
    const was = parseAssets('url', draft.details['WAS'].assetsRaw)
    expect(was.errors.length).toBe(4)
    expect(was.entries).toEqual(['https://portal.example-utility.org'])
    const ds = parseAssets('domain', draft.details['DS'].assetsRaw)
    expect(ds.errors.length).toBe(2)
    expect(ds.entries).toEqual(['example-utility.org'])
  })

  it('fails only on asset errors, not on anything else', () => {
    fillAssetErrors()
    const details = stepValidators[3]()
    expect(details.length).toBeGreaterThan(0)
    expect(stepValidators[0]()).toEqual([])
    expect(stepValidators[1]()).toEqual([])
    expect(stepValidators[2]()).toEqual([])
    expect(stepValidators[4]()).toEqual([])
  })
})

describe('fillHuge', () => {
  it('plants exactly three errors in a 2000-line paste', () => {
    fillHuge()
    const raw = draft.details['VS'].assetsRaw
    expect(raw.split('\n').length).toBe(2000)
    const { entries, errors } = parseAssets('ip', raw)
    expect(errors.length).toBe(3)
    expect(entries.length).toBe(1997)
  })
})
