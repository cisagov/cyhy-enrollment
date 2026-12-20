<script setup lang="ts">
import { ref, useId } from "vue";
import { useI18n } from "vue-i18n";

import {
  CUSTOMER_SEGMENT_IDS,
  EMPLOYEE_SIZE_IDS,
  SECTOR_GROUPS,
  employeeSizeLabelOf,
  sectorGroupLabelOf,
  sectorLabelOf,
  segmentLabelOf,
  sortedSectorIds,
} from "../../lib/constants";
import { draft } from "../../lib/enrollment";
import FieldInput from "../FieldInput.vue";
import InfoTooltip from "../InfoTooltip.vue";
import UsaIcon from "../UsaIcon.vue";

const { t } = useI18n({ useScope: "global" });
const org = draft.organization;
const openGroup = ref<string>("");
const uid = useId();

function pick(sectorId: string) {
  org.sector = sectorId;
  if (sectorId !== "other") org.sectorOtherDescription = "";
}
</script>

<template>
  <section>
    <h2>{{ t("org.title") }}</h2>

    <div class="card">
      <h3>{{ t("org.identityTitle") }}</h3>
      <div class="grid2">
        <FieldInput v-model="org.name" :label="t('org.name')" required />
        <FieldInput
          v-model="org.website"
          :label="t('org.website')"
          type="url"
          required
          placeholder="https://"
        />
        <div class="usa-form-group">
          <label class="usa-label" :for="`${uid}-size`">
            {{ t("org.employees") }}
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          <select
            :id="`${uid}-size`"
            v-model="org.employeeSize"
            class="usa-select"
            required
          >
            <option value="" disabled>{{ t("org.select") }}</option>
            <option v-for="id in EMPLOYEE_SIZE_IDS" :key="id" :value="id">
              {{ employeeSizeLabelOf(id) }}
            </option>
          </select>
        </div>
        <div class="usa-form-group">
          <label class="usa-label" :for="`${uid}-segment`">
            {{ t("org.segment") }}
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          <select
            :id="`${uid}-segment`"
            v-model="org.customerSegment"
            class="usa-select"
            required
          >
            <option value="" disabled>{{ t("org.select") }}</option>
            <option v-for="id in CUSTOMER_SEGMENT_IDS" :key="id" :value="id">
              {{ segmentLabelOf(id) }}
            </option>
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>
        {{ t("org.hqTitle") }}
        <InfoTooltip>
          <i18n-t scope="global" keypath="tooltips.hq">
            <template #email>
              <a
                class="usa-link"
                href="mailto:cisainternationalaffairs@hq.dhs.gov"
                >cisainternationalaffairs@hq.dhs.gov</a
              >
            </template>
          </i18n-t>
        </InfoTooltip>
      </h3>
      <p class="usa-hint">{{ t("org.hqHint") }}</p>
      <FieldInput
        v-model="org.address.line1"
        :label="t('org.line1')"
        required
        autocomplete="address-line1"
      />
      <FieldInput
        v-model="org.address.line2"
        :label="t('org.line2')"
        autocomplete="address-line2"
      />
      <div class="grid2">
        <FieldInput
          v-model="org.address.city"
          :label="t('org.city')"
          required
          autocomplete="address-level2"
        />
        <FieldInput
          v-model="org.address.county"
          :label="t('org.county')"
          required
        />
        <FieldInput
          v-model="org.address.stateTerritory"
          :label="t('org.state')"
          required
          autocomplete="address-level1"
        />
        <FieldInput
          v-model="org.address.zipPostal"
          :label="t('org.zip')"
          required
          autocomplete="postal-code"
        />
      </div>
      <FieldInput
        v-model="org.address.country"
        :label="t('org.country')"
        required
        autocomplete="country-name"
      />
    </div>

    <div class="card">
      <h3>
        {{ t("org.sectorTitle") }}
        <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        <InfoTooltip>
          <i18n-t scope="global" keypath="tooltips.sector">
            <template #link>
              <a
                class="usa-link"
                href="https://www.cisa.gov/topics/critical-infrastructure-security-and-resilience/critical-infrastructure-sectors"
                target="_blank"
                rel="noreferrer"
                >{{ t("tooltips.sectorLink") }}</a
              >
            </template>
          </i18n-t>
        </InfoTooltip>
      </h3>
      <p class="usa-hint">{{ t("org.sectorHint") }}</p>
      <div class="usa-accordion usa-accordion--bordered">
        <template v-for="g in SECTOR_GROUPS" :key="g.id">
          <h4 class="usa-accordion__heading">
            <button
              type="button"
              class="usa-accordion__button sector-group-btn"
              :aria-expanded="openGroup === g.id"
              @click="openGroup = openGroup === g.id ? '' : g.id"
            >
              {{ sectorGroupLabelOf(g.id) }}
              <span
                v-if="g.sectorIds.includes(org.sector)"
                class="usa-tag sector-tag"
              >
                <UsaIcon icon="check" /> {{ sectorLabelOf(org.sector) }}
              </span>
            </button>
          </h4>
          <div
            v-show="openGroup === g.id"
            class="usa-accordion__content usa-prose"
          >
            <div v-for="id in sortedSectorIds(g)" :key="id" class="usa-radio">
              <input
                :id="`${uid}-${id}`"
                class="usa-radio__input"
                type="radio"
                name="sector"
                :value="id"
                :checked="org.sector === id"
                @change="pick(id)"
              />
              <label class="usa-radio__label" :for="`${uid}-${id}`">
                {{ sectorLabelOf(id) }}
              </label>
            </div>
          </div>
        </template>
      </div>
      <div v-if="org.sector === 'other'" class="usa-form-group">
        <label class="usa-label" :for="`${uid}-other`">
          {{ t("org.otherLabel") }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <textarea
          :id="`${uid}-other`"
          v-model="org.sectorOtherDescription"
          class="usa-textarea"
          rows="2"
        ></textarea>
      </div>
    </div>
  </section>
</template>
