// Lookup values mirroring the database seed data (api/db/migrations/
// 0001_init.sql). The server validates authoritatively against its tables;
// these drive the form controls. Working-assumption taxonomies -- expect
// the sector mapping and option lists to change when confirmed.

import type { AssetKind } from './assetValidation'

export type ServiceId = 'VS' | 'WAS' | 'DS'

export interface ServiceMeta {
  id: ServiceId
  label: string
  description: string
  assetKind: AssetKind
  assetLabel: string
  assetHint: string
}

export const SERVICES: ServiceMeta[] = [
  {
    id: 'VS',
    label: 'Vulnerability Scanning',
    description:
      'Recurring scans of your public-facing networks for known vulnerabilities.',
    assetKind: 'ip',
    assetLabel: 'Public-facing networks (IPv4 or IPv6)',
    assetHint:
      'CIDR (198.51.100.0/24, 2600:1f18::/32), range ' +
      '(198.51.100.1-198.51.100.200), or single IP -- one per line or ' +
      'comma-separated.',
  },
  {
    id: 'WAS',
    label: 'Web Application Scanning',
    description:
      'Scans of your publicly accessible web applications for common flaws.',
    assetKind: 'url',
    assetLabel: 'Public web applications',
    assetHint: 'Full URLs, e.g. https://portal.agency.gov -- one per line.',
  },
  {
    id: 'DS',
    label: 'Domain Scanning',
    description:
      'DNS enumeration and scanning of your public domains. Requires ' +
      'Vulnerability Scanning; available to eligible organizations.',
    assetKind: 'domain',
    assetLabel: 'Public domains',
    assetHint:
      'Bare domains without http(s)://, e.g. agency.gov -- one per line.',
  },
]

export const EMPLOYEE_SIZES = [
  { id: '1-49', label: '1-49' },
  { id: '50-249', label: '50-249' },
  { id: '250-999', label: '250-999' },
  { id: '1000-4999', label: '1,000-4,999' },
  { id: '5000+', label: '5,000+' },
] as const

export const CUSTOMER_SEGMENTS = [
  { id: 'FEDERAL', label: 'Federal Government' },
  { id: 'STATE', label: 'State Government' },
  { id: 'LOCAL', label: 'Local Government' },
  { id: 'TRIBAL', label: 'Tribal Government' },
  { id: 'TERRITORIAL', label: 'Territorial Government' },
  { id: 'PRIVATE', label: 'Private Sector' },
] as const

export interface SectorOption {
  id: string
  label: string
}

/** Sector accordion groups; ids match the sector lookup table. */
export const SECTOR_GROUPS: Array<{ group: string; sectors: SectorOption[] }> = [
  {
    group: 'Government & Public Services',
    sectors: [
      { id: 'government-facilities', label: 'Government Facilities' },
      { id: 'emergency-services', label: 'Emergency Services' },
      { id: 'election-infrastructure', label: 'Election Infrastructure' },
      { id: 'nuclear', label: 'Nuclear Reactors, Materials, & Waste' },
    ],
  },
  {
    group: 'Physical Infrastructure',
    sectors: [
      { id: 'transportation-systems', label: 'Transportation Systems' },
      { id: 'dams', label: 'Dams' },
      { id: 'commercial-facilities', label: 'Commercial Facilities' },
      { id: 'water-wastewater', label: 'Water & Wastewater Systems' },
    ],
  },
  {
    group: 'Industrial & Energy',
    sectors: [
      { id: 'energy', label: 'Energy' },
      { id: 'chemical', label: 'Chemical' },
      { id: 'critical-manufacturing', label: 'Critical Manufacturing' },
      { id: 'defense-industrial-base', label: 'Defense Industrial Base' },
    ],
  },
  {
    group: 'Digital & Communications',
    sectors: [
      { id: 'information-technology', label: 'Information Technology' },
      { id: 'communications', label: 'Communications' },
    ],
  },
  {
    group: 'Lifeline Services',
    sectors: [
      { id: 'healthcare-public-health', label: 'Healthcare & Public Health' },
      { id: 'financial-services', label: 'Financial Services' },
      { id: 'food-agriculture', label: 'Food & Agriculture' },
    ],
  },
  {
    group: 'Additional Options',
    sectors: [{ id: 'other', label: 'Other' }],
  },
]

// Alphabetical within each group, regardless of entry order above.
for (const g of SECTOR_GROUPS)
  g.sectors.sort((a, b) => a.label.localeCompare(b.label))

export const LIFELINE_GROUP = 'Lifeline Services'
export const DS_ELIGIBLE_SEGMENTS = new Set([
  'FEDERAL', 'STATE', 'LOCAL', 'TRIBAL', 'TERRITORIAL',
])

export function sectorGroupOf(sectorId: string): string | undefined {
  return SECTOR_GROUPS.find((g) => g.sectors.some((s) => s.id === sectorId))
    ?.group
}

/** Display label for a sector id (falls back to the id itself). */
export function sectorLabelOf(sectorId: string): string {
  for (const g of SECTOR_GROUPS)
    for (const s of g.sectors) if (s.id === sectorId) return s.label
  return sectorId
}

/** Display label for a customer segment id. */
export function segmentLabelOf(segmentId: string): string {
  return CUSTOMER_SEGMENTS.find((s) => s.id === segmentId)?.label ?? segmentId
}

/** Display label for an employee-size id. */
export function employeeSizeLabelOf(sizeId: string): string {
  return EMPLOYEE_SIZES.find((s) => s.id === sizeId)?.label ?? sizeId
}

export const PASSWORD_DELIVERY_LABELS: Record<string, string> = {
  technical_poc_email: 'Technical point of contact email',
  distribution_email: 'Distribution email',
}

// Realistic placeholder legal/administrative text for look-and-feel
// validation. NONE of it is approved: final attestation and acceptance
// letter language is pending OCC; the OMB control number requires PRA
// clearance; the support contact needs confirmation from the CyHy team.
export const ATTESTATION_VERSION = 'draft-1'
export const ACCEPTANCE_LETTER_VERSION = 'draft-3'
export const ATTESTATION_TEXT =
  'I confirm that I am authorized to enroll this organization in CISA ' +
  'Cyber Hygiene services and that the information I provide is accurate ' +
  'to the best of my knowledge.'

// Adapted from the production CyHy Dashboard Terms of Use
// (cisagov/XFD frontend/src/components/Dialog/TermsOfUse/TermsOfUse.tsx)
// -- real CISA legal language for authorizing scanning of submitted
// assets, reframed from a dashboard account to this enrollment. Still a
// placeholder until OCC approves enrollment-specific text.
export const ACCEPTANCE_LETTER = {
  intro:
    'The organization identified in this enrollment ("the Organization") ' +
    "requests CISA's technical assistance to detect vulnerabilities and " +
    'configuration issues through the Cyber Hygiene services selected in ' +
    'this enrollment, and agrees to the following:',
  terms: [
    'The Organization has authority to authorize scanning and evaluation ' +
      'of the public-facing networks, systems, and domains submitted in ' +
      'this enrollment, and authorizes CISA to conduct such scanning;',
    'The Organization agrees to promptly update or change the ' +
      'information used to identify the assets to be scanned pursuant to ' +
      'this authorization;',
    'The Organization agrees to comply with any notification or ' +
      'authorization requirement that any third party operating or ' +
      'maintaining its public-facing assets may impose on external ' +
      'vulnerability scanning, and to request modification of scanning ' +
      'if external scanning of those resources is later prohibited;',
    'The Organization accepts that, while CISA will use best efforts to ' +
      'conduct scans in a way that minimizes risk, scanning activity ' +
      "creates some risk of degradation in performance to the " +
      "Organization's systems and networks;",
    'The Organization agrees that CISA may share gathered data with ' +
      'other federal agencies with cybersecurity responsibilities, with ' +
      'the Multi-State Information Sharing and Analysis Center, and with ' +
      'the Election Infrastructure Information Sharing and Analysis ' +
      'Center;',
    'The Organization accepts that CISA may modify or discontinue the ' +
      'service at any time;',
    'The Organization acknowledges that use of the service is governed ' +
      'exclusively by federal law and that CISA provides no warranties ' +
      'of any kind, including that scanning may detect only a limited ' +
      'range of vulnerabilities or configuration issues and that there ' +
      'is no guarantee that all issues present will be detected;',
    "The Organization accepts that, at CISA's sole discretion, CISA may " +
      'suspend or terminate the service.',
  ],
  closing:
    'By signing below, the undersigned certifies that they are ' +
    "authorized to make these certifications on the Organization's " +
    'behalf.',
}

// Placeholder pending Paperwork Reduction Act clearance.
export const OMB_CONTROL_NUMBER = '1670-0042'
export const OMB_EXPIRATION = '12/31/2028'

// Published on cisa.gov/cyber-hygiene-services (verified Dec 2026):
// the real intake channel and service timeframes.
export const SUPPORT_EMAIL = 'vulnerability@cisa.dhs.gov'
export const SERVICE_START_TIMEFRAME = 'three business days'
export const REPORTS_TIMEFRAME = 'about two weeks'

export const HAVE_READY = [
  'Your contact information, using your organizational email address',
  "Your organization's details and headquarters address",
  'Technical point of contact name(s), email, and phone',
  'Public IP addresses or ranges for vulnerability scanning',
  'Public web application URLs and domains, if requesting those services',
]
