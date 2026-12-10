// Wizard state and submission assembly. One reactive draft object; steps
// validate slices of it. buildSubmission() maps the draft onto the wire
// contract (EnrollmentSubmission from the generated types).

import { computed, reactive, ref, watch } from 'vue'

import type { EnrollmentReceipt, EnrollmentSubmission } from '../api/client'
import { parseAssets } from './assetValidation'
import {
  ACCEPTANCE_LETTER_VERSION,
  ATTESTATION_VERSION,
  DS_ELIGIBLE_SEGMENTS,
  LIFELINE_GROUP,
  SERVICES,
  sectorGroupOf,
  type ServiceId,
} from './constants'

export interface PocDraft {
  firstName: string
  lastName: string
  jobTitle: string
  email: string
  phone: string
  appliesTo: ServiceId[]
}

export interface ServiceDetailDraft {
  scanOption: 'right_away' | 'specific_date'
  scanDate: string
  assetsRaw: string
}

const emptyPoc = (): PocDraft => ({
  firstName: '', lastName: '', jobTitle: '', email: '', phone: '',
  appliesTo: [],
})

const emptyDetail = (): ServiceDetailDraft => ({
  scanOption: 'right_away', scanDate: '', assetsRaw: '',
})

export const draft = reactive({
  attestationConfirmed: false,
  submitter: { firstName: '', lastName: '', email: '', phone: '' },
  organization: {
    name: '', website: '', employeeSize: '', customerSegment: '',
    address: {
      line1: '', line2: '', city: '', county: '', stateTerritory: '',
      zipPostal: '', country: 'United States of America',
    },
    sector: '', sectorOtherDescription: '',
  },
  selectedServices: [] as ServiceId[],
  details: {} as Record<ServiceId, ServiceDetailDraft>,
  technicalPocs: [emptyPoc()] as PocDraft[],
  distributionEmail: '', // one address for all selected services (MVP)
  passwordDeliveryMethod: '' as '' | 'technical_poc_email' | 'distribution_email',
  signature: { method: 'typed' as 'typed' | 'drawn', typedName: '', drawnData: '' },
})

// Submission outcome, shared between the wizard shell, the review step,
// and the router guard.
export const receipt = ref<EnrollmentReceipt | null>(null)
export const serverErrors = ref<
  Array<{ path: string; message: string; line?: number }>
>([])
export const submitting = ref(false)

const defaultDraft = JSON.stringify(draft)

/** Reset the in-memory draft (after submission, or "start over"). */
export function resetDraft() {
  const fresh = JSON.parse(defaultDraft)
  for (const key of Object.keys(draft) as Array<keyof typeof draft>)
    (draft as Record<string, unknown>)[key] = fresh[key]
}

// Draft persistence: survives reloads, dies with the tab. Deliberately
// sessionStorage, not localStorage -- the asset list is an attack-surface
// map and must not outlive the tab on shared machines. The whole draft
// persists uniformly, attestation and signature included. Versioned:
// stale shapes are discarded rather than half-hydrated.
const STORAGE_KEY = 'cyhy-enrollment-draft'
const STORAGE_VERSION = 1
let boundStorage: Storage | null = null

/** Hydrate the draft from storage and keep storage in sync. Call once. */
export function bindDraftStorage(storage: Storage) {
  boundStorage = storage
  const saved = storage.getItem(STORAGE_KEY)
  if (saved) {
    try {
      const data = JSON.parse(saved)
      if (data.v === STORAGE_VERSION)
        for (const key of Object.keys(draft) as Array<keyof typeof draft>)
          if (key in data.draft)
            (draft as Record<string, unknown>)[key] = data.draft[key]
    } catch {
      // Unreadable blob: discard silently; the empty form is the fallback.
    }
  }
  watch(
    draft,
    () => {
      if (receipt.value) storage.removeItem(STORAGE_KEY)
      else
        storage.setItem(
          STORAGE_KEY,
          JSON.stringify({ v: STORAGE_VERSION, draft }),
        )
    },
    { deep: true },
  )
}

/** Drop the stored draft (after successful submission). */
export function clearStoredDraft() {
  boundStorage?.removeItem(STORAGE_KEY)
}

export const dsEligible = computed(
  () =>
    sectorGroupOf(draft.organization.sector) === LIFELINE_GROUP ||
    DS_ELIGIBLE_SEGMENTS.has(draft.organization.customerSegment),
)

export function toggleService(id: ServiceId) {
  const i = draft.selectedServices.indexOf(id)
  if (i >= 0) {
    draft.selectedServices.splice(i, 1)
    if (id === 'VS') {
      const d = draft.selectedServices.indexOf('DS')
      if (d >= 0) draft.selectedServices.splice(d, 1)
    }
  } else {
    draft.selectedServices.push(id)
    if (id === 'DS' && !draft.selectedServices.includes('VS'))
      draft.selectedServices.push('VS')
    draft.details[id] ??= emptyDetail()
  }
  draft.details['VS'] ??= emptyDetail()
  // Drop POC assignments to services no longer selected.
  for (const poc of draft.technicalPocs)
    poc.appliesTo = poc.appliesTo.filter((s) =>
      draft.selectedServices.includes(s),
    )
}

// ASCII-only: IDN email domains are punycoded on blur (lib/email.ts)
// before this runs; a non-ASCII mailbox name is a real error.
const EMAIL_RE = /^[!-~]+@[!-~]+\.[!-~]+$/
const PHONE_RE = /^\d{3}-\d{3}-\d{4}$/
const URL_RE = /^https?:\/\/\S+$/i

export function scanDateBounds(): { min: string; max: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const today = new Date()
  const max = new Date(today)
  max.setMonth(max.getMonth() + 1)
  if (max.getDate() !== today.getDate()) max.setDate(0) // clamp like the server
  return { min: iso(today), max: iso(max) }
}

export function validateStart(): string[] {
  const e: string[] = []
  const s = draft.submitter
  if (!draft.attestationConfirmed) e.push('Confirm the authorization statement.')
  if (!s.firstName.trim() || !s.lastName.trim()) e.push('Enter your first and last name.')
  if (!EMAIL_RE.test(s.email)) e.push('Enter a valid email address.')
  if (!PHONE_RE.test(s.phone)) e.push('Enter a phone number as 555-555-0100.')
  return e
}

export function validateOrganization(): string[] {
  const e: string[] = []
  const o = draft.organization
  if (!o.name.trim()) e.push('Enter the organization name.')
  if (!URL_RE.test(o.website)) e.push('Enter the website as a full URL (https://...).')
  if (!o.employeeSize) e.push('Select an employee size.')
  if (!o.customerSegment) e.push('Select a customer segment.')
  const a = o.address
  if (!a.line1.trim() || !a.city.trim() || !a.county.trim() ||
      !a.stateTerritory.trim() || !a.zipPostal.trim() || !a.country.trim())
    e.push('Complete the headquarters address.')
  if (!o.sector) e.push('Select a critical infrastructure sector.')
  if (o.sector === 'other' && !o.sectorOtherDescription.trim())
    e.push('Describe your sector when selecting Other.')
  return e
}

export function validateServices(): string[] {
  const e: string[] = []
  if (draft.selectedServices.length === 0) e.push('Select at least one service.')
  if (draft.selectedServices.includes('DS') && !dsEligible.value)
    e.push('This organization is not eligible for Domain Scanning.')
  return e
}

export function validateDetails(): string[] {
  const e: string[] = []
  for (const id of draft.selectedServices) {
    const meta = SERVICES.find((s) => s.id === id)!
    const d = draft.details[id]
    const { entries, errors } = parseAssets(meta.assetKind, d.assetsRaw)
    if (!d.assetsRaw.trim() || entries.length === 0)
      e.push(`${meta.label}: enter at least one asset.`)
    if (errors.length > 0)
      e.push(`${meta.label}: fix ${errors.length} asset format error(s).`)
    if (d.scanOption === 'specific_date') {
      const { min, max } = scanDateBounds()
      if (!d.scanDate || d.scanDate < min || d.scanDate > max)
        e.push(`${meta.label}: pick a start date between today and one month out.`)
    }
  }
  const pocs = draft.technicalPocs
  if (pocs.length === 0) e.push('Add at least one technical point of contact.')
  for (const [i, p] of pocs.entries()) {
    const who = `Technical POC ${i + 1}`
    if (!p.firstName.trim() || !p.lastName.trim()) e.push(`${who}: enter a name.`)
    if (!EMAIL_RE.test(p.email)) e.push(`${who}: enter a valid email.`)
    if (!PHONE_RE.test(p.phone)) e.push(`${who}: enter a phone as 555-555-0100.`)
    if (p.appliesTo.length === 0) e.push(`${who}: assign at least one service.`)
  }
  const covered = new Set(pocs.flatMap((p) => p.appliesTo))
  for (const id of draft.selectedServices)
    if (!covered.has(id)) e.push(`No technical POC covers ${id}.`)
  if (!EMAIL_RE.test(draft.distributionEmail))
    e.push('Enter a valid distribution email address.')
  if (!draft.passwordDeliveryMethod)
    e.push('Choose how report passwords should be delivered.')
  return e
}

/** Per-step validators, wizard order. */
export const stepValidators: Array<() => string[]> = [
  validateStart,
  validateOrganization,
  validateServices,
  validateDetails,
  () => validateSignature(),
]

/**
 * The furthest step the user may currently occupy: the first step whose
 * own validation fails (you may BE on an invalid step, not beyond it).
 * Signature validity gates submission, not entry to the review step.
 */
export function furthestValidStep(): number {
  for (let i = 0; i < stepValidators.length - 1; i++)
    if (stepValidators[i]().length > 0) return i
  return stepValidators.length - 1
}

export function validateSignature(): string[] {
  const e: string[] = []
  const s = draft.signature
  if (s.method === 'typed' && !s.typedName.trim())
    e.push('Type your full legal name to sign.')
  if (s.method === 'drawn' && !s.drawnData) e.push('Draw your signature to sign.')
  return e
}

export function buildSubmission(idempotencyKey: string): EnrollmentSubmission {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const o = draft.organization
  return {
    idempotencyKey,
    attestation: { confirmed: true, version: ATTESTATION_VERSION },
    acceptanceLetterVersion: ACCEPTANCE_LETTER_VERSION,
    submitter: { ...draft.submitter },
    organization: {
      name: o.name,
      website: o.website,
      employeeSize: o.employeeSize as never,
      customerSegment: o.customerSegment as never,
      address: {
        line1: o.address.line1,
        ...(o.address.line2 ? { line2: o.address.line2 } : {}),
        city: o.address.city,
        county: o.address.county,
        stateTerritory: o.address.stateTerritory,
        zipPostal: o.address.zipPostal,
        country: o.address.country,
      },
      sector: o.sector,
      ...(o.sector === 'other'
        ? { sectorOtherDescription: o.sectorOtherDescription }
        : {}),
    },
    services: draft.selectedServices.map((id) => {
      const meta = SERVICES.find((s) => s.id === id)!
      const d = draft.details[id]
      return {
        service: id,
        scanStart: {
          option: d.scanOption,
          ...(d.scanOption === 'specific_date' ? { date: d.scanDate } : {}),
          timezone: tz,
        },
        assets: {
          entryMethod: 'manual' as const,
          rawText: d.assetsRaw,
          entries: parseAssets(meta.assetKind, d.assetsRaw).entries,
        },
      }
    }),
    technicalPocs: draft.technicalPocs.map((p) => ({
      firstName: p.firstName,
      lastName: p.lastName,
      ...(p.jobTitle.trim() ? { jobTitle: p.jobTitle } : {}),
      email: p.email,
      phone: p.phone,
      appliesTo: [...p.appliesTo],
    })),
    distributionEmails: [{ email: draft.distributionEmail, appliesTo: ['all'] }],
    passwordDeliveryMethod: draft.passwordDeliveryMethod as never,
    signature:
      draft.signature.method === 'typed'
        ? { method: 'typed', typedName: draft.signature.typedName }
        : { method: 'drawn', drawnData: draft.signature.drawnData },
  }
}
