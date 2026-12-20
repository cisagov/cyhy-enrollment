// Lookup ids mirroring the database seed data (api/db/migrations/
// 0001_init.sql). Display labels live in the vue-i18n catalogs
// (src/locales/*.json); only ids are stored and submitted, which is what
// makes localization a catalog swap rather than a data migration.

import { t, te } from "../i18n";
import type { AssetKind } from "./assetValidation";

export type ServiceId = "VS" | "WAS" | "DS";

export const SERVICES: Array<{ id: ServiceId; assetKind: AssetKind }> = [
  { id: "VS", assetKind: "ip" },
  { id: "WAS", assetKind: "url" },
  { id: "DS", assetKind: "domain" },
];

export const EMPLOYEE_SIZE_IDS = [
  "1-49",
  "50-249",
  "250-999",
  "1000-4999",
  "5000+",
] as const;

export const CUSTOMER_SEGMENT_IDS = [
  "FEDERAL",
  "STATE",
  "LOCAL",
  "TRIBAL",
  "TERRITORIAL",
  "PRIVATE",
] as const;

/** Sector accordion groups; sector ids match the sector lookup table. */
export const SECTOR_GROUPS: Array<{ id: string; sectorIds: string[] }> = [
  {
    id: "government",
    sectorIds: [
      "election-infrastructure",
      "emergency-services",
      "government-facilities",
      "nuclear",
    ],
  },
  {
    id: "physical",
    sectorIds: [
      "commercial-facilities",
      "dams",
      "transportation-systems",
      "water-wastewater",
    ],
  },
  {
    id: "industrial",
    sectorIds: [
      "chemical",
      "critical-manufacturing",
      "defense-industrial-base",
      "energy",
    ],
  },
  { id: "digital", sectorIds: ["communications", "information-technology"] },
  {
    id: "lifeline",
    sectorIds: [
      "financial-services",
      "food-agriculture",
      "healthcare-public-health",
    ],
  },
  { id: "additional", sectorIds: ["other"] },
];

export const LIFELINE_GROUP_ID = "lifeline";
export const DS_ELIGIBLE_SEGMENTS = new Set([
  "FEDERAL",
  "STATE",
  "LOCAL",
  "TRIBAL",
  "TERRITORIAL",
]);

export function sectorGroupOf(sectorId: string): string | undefined {
  return SECTOR_GROUPS.find((g) => g.sectorIds.includes(sectorId))?.id;
}

const label = (key: string, id: string): string =>
  te(`${key}.${id}`) ? t(`${key}.${id}`) : id;

export const sectorLabelOf = (id: string) => label("options.sectors", id);
export const sectorGroupLabelOf = (id: string) =>
  label("options.sectorGroups", id);
export const segmentLabelOf = (id: string) => label("options.segments", id);
export const employeeSizeLabelOf = (id: string) => label("options.sizes", id);
export const serviceLabelOf = (id: string) =>
  te(`options.services.${id}.label`) ? t(`options.services.${id}.label`) : id;
export const passwordDeliveryLabelOf = (id: string) =>
  label("options.passwordDelivery", id);

/** Sector ids of a group, sorted by their label in the active locale. */
export function sortedSectorIds(group: { sectorIds: string[] }): string[] {
  return [...group.sectorIds].sort((a, b) =>
    sectorLabelOf(a).localeCompare(sectorLabelOf(b)),
  );
}

// Versions recorded with each submission. The displayed text lives in the
// catalogs; a future locale needs its own reviewed legal text, and the
// submission should then also record the locale it was signed in.
export const ATTESTATION_VERSION = "draft-1";
// Web adaptation of the paper form "CYBER HYGIENE: Authorization to
// Conduct Continuous Scans" DOCUMENT VERSION 6 (06/02/2026), incl. its
// Appendix B Domain Scanning terms; "draft" until QA/legal sign off on
// the adaptation.
export const ACCEPTANCE_LETTER_VERSION = "v6-draft-1";

// Placeholder pending Paperwork Reduction Act clearance.
export const OMB_CONTROL_NUMBER = "1670-0042";
export const OMB_EXPIRATION = "2028-12-31";

// Published intake channel (cisa.gov/cyber-hygiene-services, Dec 2026).
export const SUPPORT_EMAIL = "vulnerability@cisa.dhs.gov";
