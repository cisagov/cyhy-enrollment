<script setup lang="ts">
import { useId } from 'vue'

import { ATTESTATION_TEXT } from '../../lib/constants'
import { draft } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const attestId = useId()
</script>

<template>
  <section>
    <h2>Enroll in Cyber Hygiene</h2>
    <p class="usa-intro">
      Request CISA's no-cost Cyber Hygiene scanning services for your
      organization.
    </p>
    <p>
      Enrollment takes about 5-10 minutes. Have your organization's
      details and a list of its internet-facing assets (IP ranges, web
      applications, domains) ready.
    </p>

    <div class="card">
      <h3>Your information</h3>
      <p class="usa-hint">
        You are the point of contact for this enrollment. Use your
        organizational email address.
      </p>
      <div class="grid2">
        <FieldInput v-model="draft.submitter.firstName" label="First name" required autocomplete="given-name" />
        <FieldInput v-model="draft.submitter.lastName" label="Last name" required autocomplete="family-name" />
        <FieldInput v-model="draft.submitter.email" label="Email" type="email" format="email" required placeholder="you@agency.gov" autocomplete="email" />
        <FieldInput v-model="draft.submitter.phone" label="Phone number" format="phone" required placeholder="555-555-0100" autocomplete="tel" />
      </div>
    </div>

    <div class="card">
      <h3>Authorization</h3>
      <div class="usa-checkbox">
        <input
          :id="attestId"
          v-model="draft.attestationConfirmed"
          class="usa-checkbox__input"
          type="checkbox"
        />
        <label class="usa-checkbox__label" :for="attestId">
          {{ ATTESTATION_TEXT }}
        </label>
      </div>
    </div>
  </section>
</template>
