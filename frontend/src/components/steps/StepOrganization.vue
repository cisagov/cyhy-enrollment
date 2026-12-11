<script setup lang="ts">
import { ref, useId } from 'vue'

import {
  CUSTOMER_SEGMENTS,
  EMPLOYEE_SIZES,
  SECTOR_GROUPS,
} from '../../lib/constants'
import { draft } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const org = draft.organization
const openGroup = ref<string>('')
const uid = useId()

function pick(sectorId: string) {
  org.sector = sectorId
  if (sectorId !== 'other') org.sectorOtherDescription = ''
}
</script>

<template>
  <section>
    <h2>Organization profile</h2>

    <div class="card">
      <h3>Organization identity</h3>
      <div class="grid2">
        <FieldInput v-model="org.name" label="Organization name" required />
        <FieldInput v-model="org.website" label="Organization website" type="url" required placeholder="https://" />
        <div class="usa-form-group">
          <label class="usa-label" :for="`${uid}-size`">
            Number of employees
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          <select :id="`${uid}-size`" v-model="org.employeeSize" class="usa-select" required>
            <option value="" disabled>Select</option>
            <option v-for="s in EMPLOYEE_SIZES" :key="s.id" :value="s.id">{{ s.label }}</option>
          </select>
        </div>
        <div class="usa-form-group">
          <label class="usa-label" :for="`${uid}-segment`">
            Customer segment
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </label>
          <select :id="`${uid}-segment`" v-model="org.customerSegment" class="usa-select" required>
            <option value="" disabled>Select</option>
            <option v-for="s in CUSTOMER_SEGMENTS" :key="s.id" :value="s.id">{{ s.label }}</option>
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>Headquarters location</h3>
      <p class="usa-hint">
        Provide your organization's primary business address, not your
        personal work location.
      </p>
      <FieldInput v-model="org.address.line1" label="Address line 1" required autocomplete="address-line1" />
      <FieldInput v-model="org.address.line2" label="Address line 2" autocomplete="address-line2" />
      <div class="grid2">
        <FieldInput v-model="org.address.city" label="City" required autocomplete="address-level2" />
        <FieldInput v-model="org.address.county" label="County" required />
        <FieldInput v-model="org.address.stateTerritory" label="State / territory" required autocomplete="address-level1" />
        <FieldInput v-model="org.address.zipPostal" label="ZIP / postal code" required autocomplete="postal-code" />
      </div>
      <FieldInput v-model="org.address.country" label="Country" required autocomplete="country-name" />
    </div>

    <div class="card">
      <h3>
        Critical infrastructure sector
        <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
      </h3>
      <p class="usa-hint">
        Choose the sector that best matches your organization's primary
        mission.
      </p>
      <div class="usa-accordion usa-accordion--bordered">
        <template v-for="g in SECTOR_GROUPS" :key="g.group">
          <h4 class="usa-accordion__heading">
            <button
              type="button"
              class="usa-accordion__button"
              :aria-expanded="openGroup === g.group"
              @click="openGroup = openGroup === g.group ? '' : g.group"
            >
              {{ g.group }}
              <span v-if="g.sectors.some((s) => s.id === org.sector)" class="picked">
                ({{ g.sectors.find((s) => s.id === org.sector)?.label }})
              </span>
            </button>
          </h4>
          <div v-show="openGroup === g.group" class="usa-accordion__content usa-prose">
            <div v-for="s in g.sectors" :key="s.id" class="usa-radio">
              <input
                :id="`${uid}-${s.id}`"
                class="usa-radio__input"
                type="radio"
                name="sector"
                :value="s.id"
                :checked="org.sector === s.id"
                @change="pick(s.id)"
              />
              <label class="usa-radio__label" :for="`${uid}-${s.id}`">{{ s.label }}</label>
            </div>
          </div>
        </template>
      </div>
      <div v-if="org.sector === 'other'" class="usa-form-group">
        <label class="usa-label" :for="`${uid}-other`">
          Describe your sector
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <textarea :id="`${uid}-other`" v-model="org.sectorOtherDescription" class="usa-textarea" rows="2"></textarea>
      </div>
    </div>
  </section>
</template>
