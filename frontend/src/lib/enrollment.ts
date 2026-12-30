// Wizard state and submission assembly. One reactive draft object; steps
// validate slices of it. buildSubmission() maps the draft onto the wire
// contract (EnrollmentSubmission from the generated types).

import { reactive, ref, watch } from "vue";

import type { EnrollmentReceipt, EnrollmentSubmission } from "../api/client";
import { currentLocale, t } from "../i18n";
import { analyzeAssets, parseAssets, tokenizeAssets } from "./assetValidation";
import {
  ACCEPTANCE_LETTER_VERSION,
  ATTESTATION_VERSION,
  SERVICES,
  serviceLabelOf,
  type ServiceId,
} from "./constants";

export interface PocDraft {
  firstName: string;
  lastName: string;
  jobTitle: string;
  email: string;
  phone: string;
  appliesTo: ServiceId[];
}

export interface ServiceDetailDraft {
  scanOption: "right_away" | "specific_date";
  scanDate: string;
  assetsRaw: string;
  // VS only: the optional domain collection, a second field in the
  // same card under the same scan start.
  domainAssetsRaw: string;
}

const emptyPoc = (): PocDraft => ({
  firstName: "",
  lastName: "",
  jobTitle: "",
  email: "",
  phone: "",
  appliesTo: [],
});

const emptyDetail = (): ServiceDetailDraft => ({
  scanOption: "right_away",
  scanDate: "",
  assetsRaw: "",
  domainAssetsRaw: "",
});

export const draft = reactive({
  attestationConfirmed: false,
  submitter: {
    firstName: "",
    lastName: "",
    jobTitle: "",
    email: "",
    phone: "",
  },
  organization: {
    name: "",
    website: "",
    employeeSize: "",
    customerSegment: "",
    address: {
      line1: "",
      line2: "",
      city: "",
      county: "",
      stateTerritory: "",
      zipPostal: "",
      country: "United States of America",
    },
    sector: "",
    sectorOtherDescription: "",
  },
  selectedServices: [] as ServiceId[],
  details: {} as Record<ServiceId, ServiceDetailDraft>,
  technicalPocs: [emptyPoc()] as PocDraft[],
  distributionEmail: "", // one address for all selected services (MVP)
  passwordDeliveryMethod: "" as
    "" | "technical_poc_email" | "distribution_email",
  signature: {
    method: "typed" as "typed" | "drawn",
    typedName: "",
    drawnData: "",
  },
});

// Submission outcome, shared between the wizard shell, the review step,
// and the router guard.
export const receipt = ref<EnrollmentReceipt | null>(null);
export const serverErrors = ref<
  Array<{ path: string; message: string; line?: number }>
>([]);
export const submitting = ref(false);

const defaultDraft = JSON.stringify(draft);

/** Reset the in-memory draft (after submission, or "start over"). */
export function resetDraft() {
  const fresh = JSON.parse(defaultDraft);
  for (const key of Object.keys(draft) as Array<keyof typeof draft>)
    (draft as Record<string, unknown>)[key] = fresh[key];
}

// Draft persistence: survives reloads, dies with the tab. Deliberately
// sessionStorage, not localStorage -- the asset list is an attack-surface
// map and must not outlive the tab on shared machines. The whole draft
// persists uniformly, attestation and signature included. Versioned:
// stale shapes are discarded rather than half-hydrated.
const STORAGE_KEY = "cyhy-enrollment-draft";
// v2: DS merged into VS (selectedServices shrank, details gained
// domainAssetsRaw); v1 drafts are discarded rather than half-hydrated.
const STORAGE_VERSION = 2;
let boundStorage: Storage | null = null;

// Defaults win for keys a stored draft lacks: a draft saved before a
// field existed must hydrate into today's shape without undefined holes
// (a shape change that missed its STORAGE_VERSION bump once blanked the
// whole form when validators walked a hole). Arrays and scalars come
// from the stored draft wholesale.
function mergeOntoDefaults(def: unknown, saved: unknown): unknown {
  if (Array.isArray(def) || Array.isArray(saved)) return saved;
  if (
    def !== null &&
    saved !== null &&
    typeof def === "object" &&
    typeof saved === "object"
  ) {
    const out: Record<string, unknown> = {
      ...(def as Record<string, unknown>),
    };
    for (const [k, v] of Object.entries(saved))
      out[k] =
        k in (def as object)
          ? mergeOntoDefaults((def as Record<string, unknown>)[k], v)
          : v;
    return out;
  }
  return saved;
}

/** Hydrate the draft from storage and keep storage in sync. Call once. */
export function bindDraftStorage(storage: Storage) {
  boundStorage = storage;
  const saved = storage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const data = JSON.parse(saved);
      if (data.v === STORAGE_VERSION) {
        const fresh = JSON.parse(defaultDraft);
        for (const key of Object.keys(draft) as Array<keyof typeof draft>)
          if (key in data.draft)
            (draft as Record<string, unknown>)[key] = mergeOntoDefaults(
              fresh[key],
              data.draft[key],
            );
        // Per-service detail objects live under dynamic keys the default
        // draft cannot carry; normalize each against the detail defaults.
        for (const [id, d] of Object.entries(draft.details))
          draft.details[id as ServiceId] = { ...emptyDetail(), ...d };
        // POC entries ride an array the merge takes wholesale; normalize
        // each against the POC defaults for the same reason.
        draft.technicalPocs = draft.technicalPocs.map((p) => ({
          ...emptyPoc(),
          ...p,
        }));
      }
    } catch {
      // Unreadable blob: discard silently; the empty form is the fallback.
    }
  }
  watch(
    draft,
    () => {
      if (receipt.value) storage.removeItem(STORAGE_KEY);
      else
        storage.setItem(
          STORAGE_KEY,
          JSON.stringify({ v: STORAGE_VERSION, draft }),
        );
    },
    { deep: true },
  );
}

/** Drop the stored draft (after successful submission). */
export function clearStoredDraft() {
  boundStorage?.removeItem(STORAGE_KEY);
}

export function toggleService(id: ServiceId) {
  const i = draft.selectedServices.indexOf(id);
  if (i >= 0) {
    draft.selectedServices.splice(i, 1);
  } else {
    draft.selectedServices.push(id);
    draft.details[id] ??= emptyDetail();
  }
  // Drop POC assignments to services no longer selected.
  for (const poc of draft.technicalPocs)
    poc.appliesTo = poc.appliesTo.filter((s) =>
      draft.selectedServices.includes(s),
    );
}

// ASCII-only: IDN email domains are punycoded on blur (lib/email.ts)
// before this runs; a non-ASCII mailbox name is a real error.
const EMAIL_RE = /^[!-~]+@[!-~]+\.[!-~]+$/;
const PHONE_RE = /^\d{3}-\d{3}-\d{4}$/;
const URL_RE = /^https?:\/\/\S+$/i;

export function scanDateBounds(): { min: string; max: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const today = new Date();
  const max = new Date(today);
  max.setMonth(max.getMonth() + 1);
  if (max.getDate() !== today.getDate()) max.setDate(0); // clamp like the server
  return { min: iso(today), max: iso(max) };
}

export function validateStart(): string[] {
  const e: string[] = [];
  const s = draft.submitter;
  if (!draft.attestationConfirmed) e.push(t("validation.attestation"));
  if (!s.firstName.trim() || !s.lastName.trim())
    e.push(t("validation.yourName"));
  if (!s.jobTitle.trim()) e.push(t("validation.jobTitle"));
  if (!EMAIL_RE.test(s.email)) e.push(t("validation.email"));
  if (!PHONE_RE.test(s.phone)) e.push(t("validation.phone"));
  return e;
}

export function validateOrganization(): string[] {
  const e: string[] = [];
  const o = draft.organization;
  if (!o.name.trim()) e.push(t("validation.orgName"));
  if (!URL_RE.test(o.website)) e.push(t("validation.website"));
  if (!o.employeeSize) e.push(t("validation.size"));
  if (!o.customerSegment) e.push(t("validation.segment"));
  const a = o.address;
  if (
    !a.line1.trim() ||
    !a.city.trim() ||
    !a.county.trim() ||
    !a.stateTerritory.trim() ||
    !a.zipPostal.trim() ||
    !a.country.trim()
  )
    e.push(t("validation.address"));
  if (!o.sector) e.push(t("validation.sector"));
  if (o.sector === "other" && !o.sectorOtherDescription.trim())
    e.push(t("validation.sectorOther"));
  return e;
}

export function validateServices(): string[] {
  const e: string[] = [];
  if (draft.selectedServices.length === 0) e.push(t("validation.serviceMin"));
  return e;
}

export function validateDetails(): string[] {
  const e: string[] = [];
  for (const id of draft.selectedServices) {
    const meta = SERVICES.find((s) => s.id === id)!;
    const service = serviceLabelOf(id);
    const d = draft.details[id];
    const tokens = tokenizeAssets(meta.assetKind, d.assetsRaw);
    const entries = tokens.filter((tok) => tok.value !== undefined).length;
    const errors = tokens.filter((tok) => tok.error !== undefined).length;
    if (!d.assetsRaw.trim() || entries === 0)
      e.push(t("validation.assetsRequired", { service }));
    if (errors > 0)
      e.push(t("validation.assetErrors", { service, n: errors }, errors));
    // Redundant entries block (severity error); the server mirrors these
    // as asset_duplicate / asset_contained. Partial overlaps only advise.
    const blocking = analyzeAssets(meta.assetKind, tokens).filter(
      (w) => w.severity === "error",
    );
    const dupes = blocking.filter((w) => w.code === "duplicate").length;
    if (dupes > 0)
      e.push(t("validation.assetDupes", { service, n: dupes }, dupes));
    const contained = blocking.filter((w) => w.code === "containedIn").length;
    if (contained > 0)
      e.push(
        t("validation.assetContained", { service, n: contained }, contained),
      );
    const overlaps = blocking.filter((w) => w.code === "overlaps").length;
    if (overlaps > 0)
      e.push(t("validation.assetOverlaps", { service, n: overlaps }, overlaps));
    // VS's optional domain collection: validated only when non-empty.
    if (id === "VS" && d.domainAssetsRaw.trim()) {
      const dTokens = tokenizeAssets("domain", d.domainAssetsRaw);
      const dErrors = dTokens.filter((tok) => tok.error !== undefined).length;
      if (dErrors > 0)
        e.push(t("validation.domainErrors", { n: dErrors }, dErrors));
      const dDupes = analyzeAssets("domain", dTokens).filter(
        (w) => w.severity === "error" && w.code === "duplicate",
      ).length;
      if (dDupes > 0)
        e.push(t("validation.domainDupes", { n: dDupes }, dDupes));
    }
    if (d.scanOption === "specific_date") {
      const { min, max } = scanDateBounds();
      if (!d.scanDate || d.scanDate < min || d.scanDate > max)
        e.push(t("validation.scanDate", { service }));
    }
  }
  const pocs = draft.technicalPocs;
  if (pocs.length === 0) e.push(t("validation.pocMin"));
  for (const [i, p] of pocs.entries()) {
    const who = t("validation.pocWho", { n: i + 1 });
    if (!p.firstName.trim() || !p.lastName.trim())
      e.push(t("validation.pocName", { who }));
    if (!EMAIL_RE.test(p.email)) e.push(t("validation.pocEmail", { who }));
    if (!PHONE_RE.test(p.phone)) e.push(t("validation.pocPhone", { who }));
    if (p.appliesTo.length === 0) e.push(t("validation.pocService", { who }));
  }
  const covered = new Set(pocs.flatMap((p) => p.appliesTo));
  for (const id of draft.selectedServices)
    if (!covered.has(id))
      e.push(t("validation.pocCover", { service: serviceLabelOf(id) }));
  if (!EMAIL_RE.test(draft.distributionEmail)) e.push(t("validation.distro"));
  if (!draft.passwordDeliveryMethod) e.push(t("validation.pwd"));
  return e;
}

/** Per-step validators, wizard order. */
export const stepValidators: Array<() => string[]> = [
  validateStart,
  validateOrganization,
  validateServices,
  validateDetails,
  () => validateSignature(),
];

/**
 * The furthest step the user may currently occupy: the first step whose
 * own validation fails (you may BE on an invalid step, not beyond it).
 * Signature validity gates submission, not entry to the review step.
 */
export function furthestValidStep(): number {
  for (let i = 0; i < stepValidators.length - 1; i++)
    if (stepValidators[i]().length > 0) return i;
  return stepValidators.length - 1;
}

export function validateSignature(): string[] {
  const e: string[] = [];
  const s = draft.signature;
  if (s.method === "typed" && !s.typedName.trim())
    e.push(t("validation.signTyped"));
  if (s.method === "drawn" && !s.drawnData) e.push(t("validation.signDrawn"));
  return e;
}

export function buildSubmission(idempotencyKey: string): EnrollmentSubmission {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const o = draft.organization;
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
      ...(o.sector === "other"
        ? { sectorOtherDescription: o.sectorOtherDescription }
        : {}),
    },
    services: draft.selectedServices.map((id) => {
      const meta = SERVICES.find((s) => s.id === id)!;
      const d = draft.details[id];
      const domainRaw = id === "VS" ? d.domainAssetsRaw.trim() : "";
      return {
        service: id,
        scanStart: {
          option: d.scanOption,
          ...(d.scanOption === "specific_date" ? { date: d.scanDate } : {}),
          timezone: tz,
        },
        assets: {
          entryMethod: "manual" as const,
          rawText: d.assetsRaw,
          entries: parseAssets(meta.assetKind, d.assetsRaw).entries,
        },
        ...(domainRaw
          ? {
              domainAssets: {
                entryMethod: "manual" as const,
                rawText: d.domainAssetsRaw,
                entries: parseAssets("domain", d.domainAssetsRaw).entries,
              },
            }
          : {}),
      };
    }),
    technicalPocs: draft.technicalPocs.map((p) => ({
      firstName: p.firstName,
      lastName: p.lastName,
      ...(p.jobTitle.trim() ? { jobTitle: p.jobTitle } : {}),
      email: p.email,
      phone: p.phone,
      appliesTo: [...p.appliesTo],
    })),
    distributionEmails: [
      { email: draft.distributionEmail, appliesTo: ["all"] },
    ],
    passwordDeliveryMethod: draft.passwordDeliveryMethod as never,
    signature:
      draft.signature.method === "typed"
        ? { method: "typed", typedName: draft.signature.typedName }
        : { method: "drawn", drawnData: draft.signature.drawnData },
    signedLocale: currentLocale(),
  };
}
