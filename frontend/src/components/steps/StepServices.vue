<script setup lang="ts">
import { useId } from 'vue'

import { SERVICES } from '../../lib/constants'
import { draft, dsEligible, toggleService } from '../../lib/enrollment'

const uid = useId()
</script>

<template>
  <section>
    <h2>Service selection</h2>
    <p>
      CISA recommends enrolling in all scanning services your organization
      is eligible for. Select at least one.
    </p>
    <template v-for="s in SERVICES" :key="s.id">
      <div v-if="s.id !== 'DS' || dsEligible" class="usa-checkbox">
        <input
          :id="`${uid}-${s.id}`"
          class="usa-checkbox__input usa-checkbox__input--tile"
          type="checkbox"
          :checked="draft.selectedServices.includes(s.id)"
          @change="toggleService(s.id)"
        />
        <label class="usa-checkbox__label" :for="`${uid}-${s.id}`">
          {{ s.label }}
          <span v-if="s.id === 'DS'" class="usa-tag usa-tag--new">NEW</span>
          <span class="usa-checkbox__label-description">{{ s.description }}</span>
        </label>
      </div>
    </template>
    <p v-if="!dsEligible" class="usa-hint">
      Domain Scanning is shown only to eligible organizations (based on
      sector and customer segment).
    </p>
  </section>
</template>
