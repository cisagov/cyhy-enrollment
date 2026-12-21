<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { useI18n } from "vue-i18n";

import { parseAssets, v4AddressCount } from "../../lib/assetValidation";
import {
  SERVICES,
  SUPPORT_EMAIL,
  employeeSizeLabelOf,
  passwordDeliveryLabelOf,
  sectorLabelOf,
  segmentLabelOf,
  serviceLabelOf,
  type ServiceId,
} from "../../lib/constants";
import { draft, serverErrors } from "../../lib/enrollment";
import ServicePill from "../ServicePill.vue";
import SignaturePad from "../SignaturePad.vue";

interface ReviewRow {
  k: string;
  v: string;
  svc?: ServiceId[];
}

const { t, tm, rt } = useI18n({ useScope: "global" });
const uid = useId();
const open = ref<string>("");

// Org and contact details stay visible at all times; only the
// per-service parameters collapse (behind summarized accordions).
const flatSections = computed(() => [
  {
    id: "submitter",
    title: t("review.sections.you"),
    rows: [
      {
        k: t("review.rows.name"),
        v: `${draft.submitter.firstName} ${draft.submitter.lastName}`,
      },
      { k: t("review.rows.jobTitle"), v: draft.submitter.jobTitle },
      { k: t("review.rows.email"), v: draft.submitter.email },
      { k: t("review.rows.phone"), v: draft.submitter.phone },
    ] as ReviewRow[],
  },
  {
    id: "organization",
    title: t("review.sections.org"),
    rows: [
      { k: t("review.rows.name"), v: draft.organization.name },
      { k: t("review.rows.website"), v: draft.organization.website },
      {
        k: t("review.rows.employees"),
        v: employeeSizeLabelOf(draft.organization.employeeSize),
      },
      {
        k: t("review.rows.segment"),
        v: segmentLabelOf(draft.organization.customerSegment),
      },
      {
        k: t("review.rows.sector"),
        v:
          sectorLabelOf(draft.organization.sector) +
          (draft.organization.sector === "other" &&
          draft.organization.sectorOtherDescription
            ? ` - ${draft.organization.sectorOtherDescription}`
            : ""),
      },
      {
        k: t("review.rows.hq"),
        v: [
          draft.organization.address.line1,
          draft.organization.address.city,
          draft.organization.address.stateTerritory,
          draft.organization.address.zipPostal,
        ]
          .filter(Boolean)
          .join(", "),
      },
    ] as ReviewRow[],
  },
  {
    id: "contacts",
    title: t("review.sections.contacts"),
    rows: [
      ...draft.technicalPocs.map((p, i): ReviewRow => ({
        k: t("review.rows.tpoc", { n: i + 1 }),
        v: `${p.firstName} ${p.lastName} <${p.email}>`,
        svc: [...p.appliesTo],
      })),
      { k: t("review.rows.distro"), v: draft.distributionEmail },
      {
        k: t("review.rows.pwd"),
        v: passwordDeliveryLabelOf(draft.passwordDeliveryMethod),
      },
    ] as ReviewRow[],
  },
]);

const serviceSections = computed(() =>
  draft.selectedServices.map((id) => {
    const meta = SERVICES.find((s) => s.id === id)!;
    const d = draft.details[id];
    // Normalized entries: what is actually submitted and stored (IDNs as
    // punycode, CIDRs canonical) -- the signer sees the real record.
    const { entries } = parseAssets(meta.assetKind, d.assetsRaw);
    const domainEntries =
      id === "VS" && d.domainAssetsRaw.trim()
        ? parseAssets("domain", d.domainAssetsRaw).entries
        : [];
    const start =
      d.scanOption === "right_away" ? t("details.rightAway") : d.scanDate;
    let v4 = 0;
    let v6 = 0;
    if (meta.assetKind === "ip")
      for (const v of entries) {
        const n = v4AddressCount(v);
        if (n === null) v6++;
        else v4 += n;
      }
    const metas = [
      t("review.entryCount", { n: entries.length }, entries.length),
      ...(v4 > 0 ? [t("details.v4Total", { n: v4.toLocaleString() }, v4)] : []),
      ...(v6 > 0 ? [t("details.v6Total", { n: v6 }, v6)] : []),
      ...(domainEntries.length > 0
        ? [
            t(
              "review.domainCount",
              { n: domainEntries.length },
              domainEntries.length,
            ),
          ]
        : []),
      start,
    ];
    return {
      id: `svc-${id}`,
      svcId: id,
      title: serviceLabelOf(id),
      metas,
      rows: [
        { k: t("review.rows.scanStart"), v: start },
        { k: t("review.rows.assets"), v: entries.join("\n") },
        ...(domainEntries.length > 0
          ? [{ k: t("review.rows.domains"), v: domainEntries.join("\n") }]
          : []),
      ] as ReviewRow[],
    };
  }),
);
</script>

<template>
  <section>
    <h2>{{ t("review.title") }}</h2>
    <div class="usa-alert usa-alert--warning usa-alert--slim">
      <div class="usa-alert__body">
        <p class="usa-alert__text">{{ t("review.warning") }}</p>
      </div>
    </div>

    <div class="card">
      <h3>{{ t("review.letterTitle") }}</h3>
      <p class="letter-subtitle">
        <em>{{ t("letter.subtitle") }}</em>
      </p>
      <div class="letter usa-prose">
        <p>{{ t("letter.intro", { org: draft.organization.name }) }}</p>
        <p>{{ t("letter.goalsLead") }}</p>
        <ol>
          <li v-for="(g, i) in tm('letter.goals')" :key="`g${i}`">
            {{ rt(g) }}
          </li>
        </ol>
        <p v-for="(p, i) in tm('letter.conduct')" :key="`c${i}`">{{ rt(p) }}</p>
        <p>{{ t("letter.contact", { email: SUPPORT_EMAIL }) }}</p>
        <p>{{ t("letter.signLead") }}</p>
        <ul>
          <li v-for="(term, i) in tm('letter.terms')" :key="`t${i}`">
            {{ rt(term) }}
          </li>
        </ul>
        <!-- Appendix B (domain-scanning terms) is unconditional: domains
             may be added after enrollment and nobody re-signs, so every
             signer agrees to the full set of terms (maintainer decision
             on PR #6). -->
        <h4 class="letter-ds-title">{{ t("letter.dsTitle") }}</h4>
        <p v-for="(p, i) in tm('letter.dsParagraphs')" :key="`d${i}`">
          {{ rt(p) }}
        </p>
      </div>
    </div>

    <div v-for="s in flatSections" :key="s.id" class="card">
      <h3>{{ s.title }}</h3>
      <dl class="review">
        <template v-for="r in s.rows" :key="r.k">
          <dt>{{ r.k }}</dt>
          <dd>
            {{ r.v || "-" }}
            <template v-if="r.svc">
              <ServicePill v-for="sid in r.svc" :key="sid" :service="sid" />
            </template>
          </dd>
        </template>
      </dl>
    </div>

    <div class="usa-accordion usa-accordion--bordered review-accordion">
      <template v-for="s in serviceSections" :key="s.id">
        <h4 class="usa-accordion__heading">
          <button
            type="button"
            class="usa-accordion__button svc-accent"
            :class="`svc-accent--${s.svcId}`"
            :aria-expanded="open === s.id"
            @click="open = open === s.id ? '' : s.id"
          >
            {{ s.title }}
            <span class="svc-summary">
              <span v-for="(m, i) in s.metas" :key="i" class="meta-pill">{{
                m
              }}</span>
            </span>
          </button>
        </h4>
        <div v-show="open === s.id" class="usa-accordion__content">
          <dl class="review">
            <template v-for="r in s.rows" :key="r.k">
              <dt>{{ r.k }}</dt>
              <dd>{{ r.v || "-" }}</dd>
            </template>
          </dl>
        </div>
      </template>
    </div>

    <div class="card">
      <h3>{{ t("review.signTitle") }}</h3>
      <p class="usa-hint">{{ t("review.signHint") }}</p>
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          {{ t("review.signature") }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </legend>
        <div class="usa-radio checkbox-inline">
          <input
            :id="`${uid}-sig-typed`"
            v-model="draft.signature.method"
            class="usa-radio__input"
            type="radio"
            value="typed"
            name="sig"
          />
          <label class="usa-radio__label" :for="`${uid}-sig-typed`">
            {{ t("review.typed") }}
          </label>
        </div>
        <div class="usa-radio checkbox-inline">
          <input
            :id="`${uid}-sig-drawn`"
            v-model="draft.signature.method"
            class="usa-radio__input"
            type="radio"
            value="drawn"
            name="sig"
          />
          <label class="usa-radio__label" :for="`${uid}-sig-drawn`">
            {{ t("review.drawn") }}
          </label>
        </div>
      </fieldset>
      <div v-if="draft.signature.method === 'typed'" class="usa-form-group">
        <label class="usa-label" :for="`${uid}-sig-name`">
          {{ t("review.fullLegalName") }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <input
          :id="`${uid}-sig-name`"
          v-model="draft.signature.typedName"
          class="usa-input"
          type="text"
        />
      </div>
      <SignaturePad
        v-else
        :value="draft.signature.drawnData"
        @change="(d: string) => (draft.signature.drawnData = d)"
      />
    </div>

    <div v-if="serverErrors.length" class="usa-alert usa-alert--error">
      <div class="usa-alert__body">
        <ul class="usa-list">
          <li v-for="(e, i) in serverErrors" :key="i">
            <template v-if="e.path"
              >{{ e.path
              }}<template v-if="e.line"> (line {{ e.line }})</template>:
            </template>
            {{ e.message }}
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
