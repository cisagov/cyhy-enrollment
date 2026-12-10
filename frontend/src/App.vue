<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { SubmissionError, submitEnrollment } from './api/client'
import StepIndicator from './components/StepIndicator.vue'
import {
  buildSubmission,
  clearStoredDraft,
  receipt,
  resetDraft,
  serverErrors,
  stepValidators,
  submitting,
} from './lib/enrollment'
import { STEPS } from './router'

const route = useRoute()
const router = useRouter()

const current = computed(() => (route.meta.step as number | undefined) ?? 0)
const onReceipt = computed(() => route.name === 'submitted')
const isLast = computed(() => current.value === STEPS.length - 1)
const stepErrors = ref<string[]>([])

// Idempotency: keep the key stable across retries of an identical payload,
// regenerate when the payload changes (same key + new payload would 409).
let idemKey = ''
let lastPayload = ''

function next() {
  stepErrors.value = stepValidators[current.value]()
  if (stepErrors.value.length === 0 && !isLast.value) {
    router.push({ name: STEPS[current.value + 1].name })
    window.scrollTo(0, 0)
  }
}

function back() {
  stepErrors.value = []
  serverErrors.value = []
  if (current.value > 0) router.push({ name: STEPS[current.value - 1].name })
  window.scrollTo(0, 0)
}

async function submit() {
  stepErrors.value = stepValidators.flatMap((v) => v())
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
    resetDraft()
    clearStoredDraft()
    await router.push({ name: 'submitted' })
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
  <section class="usa-banner" aria-label="Official website of the United States government">
    <header class="usa-banner__header">
      <div class="usa-banner__inner">
        <div class="grid-col-auto">
          <img
            class="usa-banner__header-flag"
            src="/uswds/img/us_flag_small.png"
            alt=""
            aria-hidden="true"
          />
        </div>
        <div class="grid-col-fill tablet:grid-col-auto" aria-hidden="true">
          <p class="usa-banner__header-text">
            An official website of the United States government
          </p>
        </div>
      </div>
    </header>
  </section>

  <header class="usa-header usa-header--basic site-head">
    <div class="usa-navbar">
      <div class="usa-logo">
        <em class="usa-logo__text">CyHy Enrollment</em>
      </div>
      <span class="usa-hint agency-name">
        Cybersecurity and Infrastructure Security Agency
      </span>
    </div>
  </header>

  <main v-if="onReceipt" class="wizard-main">
    <router-view />
  </main>

  <main v-else class="wizard-main">
    <StepIndicator :steps="STEPS.map((s) => s.label)" :current="current" />

    <form class="usa-form usa-form--large" @submit.prevent="isLast ? submit() : next()">
      <router-view />

      <div v-if="stepErrors.length" class="usa-alert usa-alert--error" role="alert">
        <div class="usa-alert__body">
          <ul class="usa-list">
            <li v-for="e in stepErrors" :key="e">{{ e }}</li>
          </ul>
        </div>
      </div>

      <div class="nav-buttons">
        <button
          v-if="current > 0"
          type="button"
          class="usa-button usa-button--outline"
          @click="back"
        >
          Back
        </button>
        <button type="submit" class="usa-button" :disabled="submitting">
          {{ isLast ? (submitting ? 'Submitting…' : 'Submit enrollment') : 'Next' }}
        </button>
      </div>
    </form>
  </main>
</template>
