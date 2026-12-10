<script setup lang="ts">
import { useId } from 'vue'

import { ATTESTATION_TEXT, HAVE_READY } from '../../lib/constants'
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
    <div class="card">
      <h3>What to expect</h3>
      <p>
        Enrollment is five short steps and takes about 5&ndash;10 minutes.
        You will identify your organization, choose scanning services,
        list the internet-facing assets to scan, and sign a service
        acceptance letter. After you submit, CISA reviews the enrollment
        and follows up by email before any scanning begins.
      </p>
    </div>

    <div class="card">
      <h3>What to have ready</h3>
      <ul class="usa-list ready-list">
        <li v-for="item in HAVE_READY" :key="item">{{ item }}</li>
      </ul>
    </div>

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
      <p class="usa-hint">
        Not sure whether you are authorized? See the
        <a class="usa-link" href="https://www.cisa.gov/cyber-hygiene-services">
          Cyber Hygiene services overview</a>, or share this page's address
        with the person in your organization who is.
      </p>
    </div>
  </section>
</template>
