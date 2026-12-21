<script setup lang="ts">
import { computed, reactive, useId, watchEffect } from "vue";
import { useI18n } from "vue-i18n";

import {
  v4AddressCount,
  type AssetToken,
  type AssetWarning,
} from "../../lib/assetValidation";
import { SERVICES, type ServiceId } from "../../lib/constants";
import { draft, scanDateBounds } from "../../lib/enrollment";
import AssetEditor from "../AssetEditor.vue";
import FieldInput from "../FieldInput.vue";
import InfoTooltip from "../InfoTooltip.vue";
import UsaIcon from "../UsaIcon.vue";

const { t } = useI18n({ useScope: "global" });
const uid = useId();
const selected = computed(() =>
  SERVICES.filter((s) => draft.selectedServices.includes(s.id)),
);
const bounds = scanDateBounds();
const status = reactive<Record<string, AssetToken[]>>({});
const advisories = reactive<Record<string, AssetWarning[]>>({});
// Status-map key for VS's optional domain collection (second editor in
// the same card; VS is the only service with one).
const DOMAIN_KEY = "VS:domains";

const errorsOf = (id: string) =>
  (status[id] ?? []).filter((t) => t.error !== undefined);
const validCount = (id: string) =>
  (status[id] ?? []).filter((t) => t.value !== undefined).length;
const blockingOf = (id: string, code?: string) =>
  (advisories[id] ?? []).filter(
    (w) => w.severity === "error" && (code === undefined || w.code === code),
  ).length;
const advisoryCount = (id: string) =>
  (advisories[id] ?? []).filter((w) => w.severity !== "error").length;
const redundantCount = (id: string) =>
  blockingOf(id, "duplicate") +
  blockingOf(id, "containedIn") +
  blockingOf(id, "overlaps");

// "Merge overlapping entries": one-click, meaning-preserving repair.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const editorRefs: Record<string, any> = {};
const mergeInfo = reactive<
  Record<
    string,
    { merged: number; into: number; raw: string; undoable: boolean } | null
  >
>({});

function doMerge(id: ServiceId) {
  const res = editorRefs[id]?.mergeIp();
  mergeInfo[id] = res
    ? {
        ...res,
        raw: draft.details[id].assetsRaw,
        undoable: editorRefs[id]?.canUndo() ?? false,
      }
    : null;
}

function undoMerge(id: ServiceId) {
  editorRefs[id]?.undoLast();
  mergeInfo[id] = null;
}

/** "260 IPv4 addresses · 2 IPv6 entries" for the ip asset kind. */
function totalsOf(id: string): string {
  const values = (status[id] ?? [])
    .filter((t) => t.value !== undefined)
    .map((t) => t.value!);
  let v4 = 0;
  let v6 = 0;
  for (const v of values) {
    const n = v4AddressCount(v);
    if (n === null) v6++;
    else v4 += n;
  }
  const parts: string[] = [];
  if (v4 > 0) parts.push(t("details.v4Total", { n: v4.toLocaleString() }, v4));
  if (v6 > 0) parts.push(t("details.v6Total", { n: v6 }, v6));
  return parts.join(" · ");
}

// With a single selected service, POC assignment is implicit.
watchEffect(() => {
  if (draft.selectedServices.length === 1)
    for (const p of draft.technicalPocs)
      p.appliesTo = [...draft.selectedServices];
});

function addPoc() {
  if (draft.technicalPocs.length < 3)
    draft.technicalPocs.push({
      firstName: "",
      lastName: "",
      jobTitle: "",
      email: "",
      phone: "",
      appliesTo: [...draft.selectedServices],
    });
}

function useMyInfo(i: number) {
  const p = draft.technicalPocs[i];
  Object.assign(p, {
    firstName: draft.submitter.firstName,
    lastName: draft.submitter.lastName,
    jobTitle: draft.submitter.jobTitle,
    email: draft.submitter.email,
    phone: draft.submitter.phone,
  });
}
</script>

<template>
  <section>
    <h2>{{ t("details.title") }}</h2>

    <div
      v-for="s in selected"
      :key="s.id"
      class="card svc-accent"
      :class="`svc-accent--${s.id}`"
    >
      <h3>{{ t(`options.services.${s.id}.label`) }}</h3>

      <div class="usa-form-group">
        <label class="usa-label" :for="`${uid}-assets-${s.id}`">
          {{ t(`options.services.${s.id}.assetLabel`) }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <p class="usa-hint">{{ t(`options.services.${s.id}.assetHint`) }}</p>
        <AssetEditor
          :ref="(el) => (editorRefs[s.id] = el)"
          v-model="draft.details[s.id].assetsRaw"
          :kind="s.assetKind"
          :placeholder="t(`options.services.${s.id}.assetHint`)"
          :aria-label="t(`options.services.${s.id}.assetLabel`)"
          @status="
            (toks, warns) => {
              status[s.id] = toks;
              advisories[s.id] = warns;
              if (
                mergeInfo[s.id] &&
                draft.details[s.id].assetsRaw !== mergeInfo[s.id]!.raw
              )
                mergeInfo[s.id] = null;
            }
          "
        />
      </div>
      <div aria-live="polite">
        <p
          v-if="
            validCount(s.id) > 0 &&
            errorsOf(s.id).length === 0 &&
            blockingOf(s.id) === 0
          "
          class="ok"
        >
          <UsaIcon icon="check_circle" />
          {{ t("details.verifyOk", { n: validCount(s.id) }, validCount(s.id)) }}
          <span v-if="s.assetKind === 'ip'" class="totals">
            · {{ totalsOf(s.id) }}
          </span>
        </p>
        <p v-if="errorsOf(s.id).length > 0" class="err-summary">
          <UsaIcon icon="cancel" />
          {{
            t(
              "details.errorCount",
              { n: errorsOf(s.id).length },
              errorsOf(s.id).length,
            )
          }}
        </p>
        <p v-if="blockingOf(s.id, 'duplicate') > 0" class="err-summary">
          <UsaIcon icon="cancel" />
          {{
            t(
              "details.dupCount",
              { n: blockingOf(s.id, "duplicate") },
              blockingOf(s.id, "duplicate"),
            )
          }}
        </p>
        <p v-if="blockingOf(s.id, 'containedIn') > 0" class="err-summary">
          <UsaIcon icon="cancel" />
          {{
            t(
              "details.containedCount",
              { n: blockingOf(s.id, "containedIn") },
              blockingOf(s.id, "containedIn"),
            )
          }}
        </p>
        <p v-if="blockingOf(s.id, 'overlaps') > 0" class="err-summary">
          <UsaIcon icon="cancel" />
          {{
            t(
              "details.overlapCount",
              { n: blockingOf(s.id, "overlaps") },
              blockingOf(s.id, "overlaps"),
            )
          }}
        </p>
        <p
          v-if="
            s.assetKind === 'ip' && redundantCount(s.id) > 0 && !mergeInfo[s.id]
          "
        >
          <button
            type="button"
            class="usa-button usa-button--outline merge-btn"
            @click="doMerge(s.id)"
          >
            {{ t("details.mergeAction") }}
          </button>
        </p>
        <p v-if="mergeInfo[s.id]" class="ok">
          <UsaIcon icon="check_circle" />
          {{
            t("details.merged", {
              n: mergeInfo[s.id]!.merged,
              m: mergeInfo[s.id]!.into,
            })
          }}
          <button
            v-if="mergeInfo[s.id]!.undoable"
            type="button"
            class="usa-button usa-button--unstyled undo-btn"
            @click="undoMerge(s.id)"
          >
            {{ t("common.undo") }}
          </button>
        </p>
        <p v-if="advisoryCount(s.id) > 0" class="warn-summary">
          <UsaIcon icon="warning" />
          {{
            t(
              "details.advisories",
              { n: advisoryCount(s.id) },
              advisoryCount(s.id),
            )
          }}
        </p>
      </div>

      <template v-if="s.id === 'VS'">
        <div class="usa-form-group">
          <label class="usa-label" :for="`${uid}-domains-${s.id}`">
            {{ t("options.services.VS.domainLabel") }}
            <InfoTooltip>{{ t("tooltips.domainAssets") }}</InfoTooltip>
          </label>
          <p class="usa-hint">{{ t("options.services.VS.domainHint") }}</p>
          <AssetEditor
            v-model="draft.details[s.id].domainAssetsRaw"
            kind="domain"
            :placeholder="t('options.services.VS.domainHint')"
            :aria-label="t('options.services.VS.domainLabel')"
            @status="
              (toks, warns) => {
                status[DOMAIN_KEY] = toks;
                advisories[DOMAIN_KEY] = warns;
              }
            "
          />
        </div>
        <div aria-live="polite">
          <p
            v-if="
              validCount(DOMAIN_KEY) > 0 &&
              errorsOf(DOMAIN_KEY).length === 0 &&
              blockingOf(DOMAIN_KEY) === 0
            "
            class="ok"
          >
            <UsaIcon icon="check_circle" />
            {{
              t(
                "details.domainsOk",
                { n: validCount(DOMAIN_KEY) },
                validCount(DOMAIN_KEY),
              )
            }}
          </p>
          <p v-if="errorsOf(DOMAIN_KEY).length > 0" class="err-summary">
            <UsaIcon icon="cancel" />
            {{
              t(
                "details.errorCount",
                { n: errorsOf(DOMAIN_KEY).length },
                errorsOf(DOMAIN_KEY).length,
              )
            }}
          </p>
          <p v-if="blockingOf(DOMAIN_KEY, 'duplicate') > 0" class="err-summary">
            <UsaIcon icon="cancel" />
            {{
              t(
                "details.dupCount",
                { n: blockingOf(DOMAIN_KEY, "duplicate") },
                blockingOf(DOMAIN_KEY, "duplicate"),
              )
            }}
          </p>
          <p v-if="advisoryCount(DOMAIN_KEY) > 0" class="warn-summary">
            <UsaIcon icon="warning" />
            {{
              t(
                "details.advisories",
                { n: advisoryCount(DOMAIN_KEY) },
                advisoryCount(DOMAIN_KEY),
              )
            }}
          </p>
        </div>
      </template>

      <fieldset class="usa-fieldset scan-start">
        <legend class="usa-legend">{{ t("details.scanLegend") }}</legend>
        <div class="usa-radio">
          <input
            :id="`${uid}-start-now-${s.id}`"
            v-model="draft.details[s.id].scanOption"
            class="usa-radio__input"
            type="radio"
            value="right_away"
            :name="`start-${s.id}`"
          />
          <label class="usa-radio__label" :for="`${uid}-start-now-${s.id}`">
            {{ t("details.rightAway") }}
          </label>
        </div>
        <div class="usa-radio">
          <input
            :id="`${uid}-start-date-${s.id}`"
            v-model="draft.details[s.id].scanOption"
            class="usa-radio__input"
            type="radio"
            value="specific_date"
            :name="`start-${s.id}`"
          />
          <label class="usa-radio__label" :for="`${uid}-start-date-${s.id}`">
            {{ t("details.specificDate") }}
          </label>
        </div>
        <input
          v-if="draft.details[s.id].scanOption === 'specific_date'"
          v-model="draft.details[s.id].scanDate"
          class="usa-input date-input"
          type="date"
          :min="bounds.min"
          :max="bounds.max"
          :aria-label="t('details.scanDateAria')"
        />
      </fieldset>
    </div>

    <div class="card">
      <h3>{{ t("details.pocTitle") }}</h3>
      <p class="usa-hint">{{ t("details.pocHint") }}</p>
      <div v-for="(p, i) in draft.technicalPocs" :key="i" class="poc">
        <div class="poc-head">
          <strong>{{ t("details.poc", { n: i + 1 }) }}</strong>
          <button
            type="button"
            class="usa-button usa-button--unstyled"
            @click="useMyInfo(i)"
          >
            {{ t("details.useMyInfo") }}
          </button>
          <button
            v-if="draft.technicalPocs.length > 1"
            type="button"
            class="usa-button usa-button--unstyled danger"
            @click="draft.technicalPocs.splice(i, 1)"
          >
            {{ t("details.remove") }}
          </button>
        </div>
        <div class="grid2">
          <FieldInput
            v-model="p.firstName"
            :label="t('start.firstName')"
            required
          />
          <FieldInput
            v-model="p.lastName"
            :label="t('start.lastName')"
            required
          />
          <FieldInput v-model="p.jobTitle" :label="t('details.jobTitle')" />
          <FieldInput
            v-model="p.email"
            :label="t('start.email')"
            type="email"
            format="email"
            required
          />
          <FieldInput
            v-model="p.phone"
            :label="t('start.phone')"
            format="phone"
            required
            placeholder="555-555-0100"
          />
        </div>
        <fieldset v-if="draft.selectedServices.length > 1" class="usa-fieldset">
          <legend class="usa-legend">
            {{ t("details.appliesTo") }}
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </legend>
          <div
            v-for="id in draft.selectedServices"
            :key="id"
            class="usa-checkbox checkbox-inline"
          >
            <input
              :id="`${uid}-poc${i}-${id}`"
              v-model="p.appliesTo"
              class="usa-checkbox__input"
              type="checkbox"
              :value="id"
            />
            <label class="usa-checkbox__label" :for="`${uid}-poc${i}-${id}`">{{
              id
            }}</label>
          </div>
        </fieldset>
        <p v-else class="usa-hint">
          {{
            t("details.appliesToSingle", { service: draft.selectedServices[0] })
          }}
        </p>
      </div>
      <button
        v-if="draft.technicalPocs.length < 3"
        type="button"
        class="usa-button usa-button--outline"
        @click="addPoc"
      >
        {{ t("details.addPoc") }}
      </button>
    </div>

    <div class="card">
      <h3>{{ t("details.distroTitle") }}</h3>
      <p class="usa-hint">{{ t("details.distroHint") }}</p>
      <FieldInput
        v-model="draft.distributionEmail"
        :label="t('details.distroEmail')"
        type="email"
        format="email"
        required
        :placeholder="t('details.distroPlaceholder')"
      />
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          {{ t("details.pwdLegend") }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </legend>
        <div class="usa-radio">
          <input
            :id="`${uid}-pwd-poc`"
            v-model="draft.passwordDeliveryMethod"
            class="usa-radio__input"
            type="radio"
            value="technical_poc_email"
            name="pwd"
          />
          <label class="usa-radio__label" :for="`${uid}-pwd-poc`">
            {{ t("options.passwordDelivery.technical_poc_email") }}
          </label>
        </div>
        <div class="usa-radio">
          <input
            :id="`${uid}-pwd-distro`"
            v-model="draft.passwordDeliveryMethod"
            class="usa-radio__input"
            type="radio"
            value="distribution_email"
            name="pwd"
          />
          <label class="usa-radio__label" :for="`${uid}-pwd-distro`">
            {{ t("options.passwordDelivery.distribution_email") }}
          </label>
        </div>
      </fieldset>
    </div>
  </section>
</template>
