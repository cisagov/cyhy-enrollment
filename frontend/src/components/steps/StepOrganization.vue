<script setup lang="ts">
import { ref } from 'vue'

import {
  CUSTOMER_SEGMENTS,
  EMPLOYEE_SIZES,
  SECTOR_GROUPS,
} from '../../lib/constants'
import { draft } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const org = draft.organization
const openGroup = ref<string>('')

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
        <label class="field">
          <span class="field-label">Employee size<span class="req">*</span></span>
          <select v-model="org.employeeSize" required>
            <option value="" disabled>Select</option>
            <option v-for="s in EMPLOYEE_SIZES" :key="s.id" :value="s.id">{{ s.label }}</option>
          </select>
        </label>
        <label class="field">
          <span class="field-label">Customer segment<span class="req">*</span></span>
          <select v-model="org.customerSegment" required>
            <option value="" disabled>Select</option>
            <option v-for="s in CUSTOMER_SEGMENTS" :key="s.id" :value="s.id">{{ s.label }}</option>
          </select>
        </label>
      </div>
    </div>

    <div class="card">
      <h3>Headquarters location</h3>
      <p class="hint">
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
      <h3>Critical infrastructure sector<span class="req">*</span></h3>
      <p class="hint">
        Choose the sector that best matches your organization's primary
        mission.
      </p>
      <div
        v-for="g in SECTOR_GROUPS"
        :key="g.group"
        class="accordion"
      >
        <button
          type="button"
          class="accordion-head"
          :aria-expanded="openGroup === g.group"
          @click="openGroup = openGroup === g.group ? '' : g.group"
        >
          {{ g.group }}
          <span v-if="g.sectors.some((s) => s.id === org.sector)" class="picked">
            ({{ g.sectors.find((s) => s.id === org.sector)?.label }})
          </span>
        </button>
        <div v-show="openGroup === g.group" class="accordion-body">
          <label v-for="s in g.sectors" :key="s.id" class="check">
            <input
              type="radio"
              name="sector"
              :value="s.id"
              :checked="org.sector === s.id"
              @change="pick(s.id)"
            />
            <span>{{ s.label }}</span>
          </label>
        </div>
      </div>
      <label v-if="org.sector === 'other'" class="field">
        <span class="field-label">Describe your sector<span class="req">*</span></span>
        <textarea v-model="org.sectorOtherDescription" rows="2"></textarea>
      </label>
    </div>
  </section>
</template>
