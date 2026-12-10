<script setup lang="ts">
import { SERVICES } from '../../lib/constants'
import { draft, dsEligible, toggleService } from '../../lib/enrollment'
</script>

<template>
  <section>
    <h2>Service selection</h2>
    <p>
      CISA recommends enrolling in all scanning services your organization
      is eligible for. Select at least one.
    </p>
    <div class="service-cards">
      <template v-for="s in SERVICES" :key="s.id">
        <label
          v-if="s.id !== 'DS' || dsEligible"
          class="service-card"
          :class="{ selected: draft.selectedServices.includes(s.id) }"
        >
          <input
            type="checkbox"
            :checked="draft.selectedServices.includes(s.id)"
            @change="toggleService(s.id)"
          />
          <span>
            <strong>
              {{ s.label }}
              <em v-if="s.id === 'DS'" class="badge">NEW</em>
            </strong>
            <span class="hint">{{ s.description }}</span>
          </span>
        </label>
      </template>
    </div>
    <p v-if="!dsEligible" class="hint">
      Domain Scanning is shown only to eligible organizations (based on
      sector and customer segment).
    </p>
  </section>
</template>
