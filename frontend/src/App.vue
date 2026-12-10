<script setup lang="ts">
import { computed, ref } from 'vue'

import {
  SubmissionError,
  submitEnrollment,
  type EnrollmentReceipt,
} from './api/client'
import StepIndicator from './components/StepIndicator.vue'
import StepDetails from './components/steps/StepDetails.vue'
import StepOrganization from './components/steps/StepOrganization.vue'
import StepReview from './components/steps/StepReview.vue'
import StepServices from './components/steps/StepServices.vue'
import StepStart from './components/steps/StepStart.vue'
import {
  buildSubmission,
  validateDetails,
  validateOrganization,
  validateServices,
  validateSignature,
  validateStart,
} from './lib/enrollment'

const steps = [
  { label: 'Start', component: StepStart, validate: validateStart },
  { label: 'Organization', component: StepOrganization, validate: validateOrganization },
  { label: 'Services', component: StepServices, validate: validateServices },
  { label: 'Service details', component: StepDetails, validate: validateDetails },
  { label: 'Review & sign', component: StepReview, validate: validateSignature },
]

const current = ref(0)
const stepErrors = ref<string[]>([])
const serverErrors = ref<Array<{ path: string; message: string; line?: number }>>([])
const receipt = ref<EnrollmentReceipt | null>(null)
const submitting = ref(false)

// Idempotency: keep the key stable across retries of an identical payload,
// regenerate when the payload changes (same key + new payload would 409).
let idemKey = ''
let lastPayload = ''

const isLast = computed(() => current.value === steps.length - 1)

function next() {
  stepErrors.value = steps[current.value].validate()
  if (stepErrors.value.length === 0 && !isLast.value) {
    current.value++
    window.scrollTo(0, 0)
  }
}

function back() {
  stepErrors.value = []
  serverErrors.value = []
  if (current.value > 0) current.value--
  window.scrollTo(0, 0)
}

async function submit() {
  stepErrors.value = steps.flatMap((s) => s.validate())
  if (stepErrors.value.length > 0) return
  submitting.value = true
  serverErrors.value = []
  try {
    const body = buildSubmission(idemKey || crypto.randomUUID())
    const withoutKey = JSON.stringify({ ...body, idempotencyKey: '' })
    if (withoutKey !== lastPayload) {
      body.idempotencyKey = crypto.randomUUID()
      lastPayload = withoutKey
    }
    idemKey = body.idempotencyKey
    receipt.value = await submitEnrollment(body)
  } catch (err) {
    if (err instanceof SubmissionError && err.problem.errors) {
      serverErrors.value = err.problem.errors.map((e) => ({
        path: e.path, message: e.message, line: e.line,
      }))
    } else {
      serverErrors.value = [
        { path: '', message: 'Submission failed; please try again.' },
      ]
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <header class="site-head">
    <strong>CyHy Enrollment</strong>
    <span class="hint">Cybersecurity and Infrastructure Security Agency</span>
  </header>

  <main v-if="receipt" class="confirmation">
    <h1>Enrollment received</h1>
    <p>Your reference number:</p>
    <p class="refnum">{{ receipt.referenceNumber }}</p>
    <p>
      Keep this number — it is how you reference this enrollment when
      contacting CISA. A confirmation of next steps will follow from the
      CyHy team.
    </p>
  </main>

  <main v-else>
    <StepIndicator :steps="steps.map((s) => s.label)" :current="current" />

    <form @submit.prevent="isLast ? submit() : next()">
      <component :is="steps[current].component" :server-errors="serverErrors" />

      <ul v-if="stepErrors.length" class="errors">
        <li v-for="e in stepErrors" :key="e">{{ e }}</li>
      </ul>

      <div class="nav-buttons">
        <button v-if="current > 0" type="button" class="secondary" @click="back">
          Back
        </button>
        <button type="submit" :disabled="submitting">
          {{ isLast ? (submitting ? 'Submitting…' : 'Submit enrollment') : 'Next' }}
        </button>
      </div>
    </form>
  </main>
</template>
