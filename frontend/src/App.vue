<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  SubmissionError,
  submitEnrollment,
  VerificationChallengeError,
} from "./api/client";
import EnvironmentBanner from "./components/EnvironmentBanner.vue";
import GovBanner from "./components/GovBanner.vue";
import LanguageSelector from "./components/LanguageSelector.vue";
import SiteFooter from "./components/SiteFooter.vue";
import StepIndicator from "./components/StepIndicator.vue";
import { OMB_CONTROL_NUMBER, OMB_EXPIRATION } from "./lib/constants";
import { isProduction } from "./lib/runtimeEnv";
import { uuid } from "./lib/uuid";
import {
  buildSubmission,
  clearStoredDraft,
  receipt,
  resetDraft,
  serverErrors,
  stepValidators,
  submitting,
} from "./lib/enrollment";
import { STEPS } from "./router";

// The dev chunk (DevPanel + fixtures) ships in every build but
// lazy-loads only where shown: the vite dev server, or a deployment
// whose serve-time environment is not production. It holds no secrets,
// just fixtures that fill the form.
const DevPanel =
  import.meta.env.DEV || !isProduction
    ? defineAsyncComponent(() => import("./dev/DevPanel.vue"))
    : null;

const { t } = useI18n({ useScope: "global" });
const route = useRoute();
const router = useRouter();

const current = computed(() => (route.meta.step as number | undefined) ?? 0);
const onReceipt = computed(() => route.name === "submitted");
const isLast = computed(() => current.value === STEPS.length - 1);
const stepErrors = ref<string[]>([]);

// Idempotency: keep the key stable across retries of an identical payload,
// regenerate when the payload changes (same key + new payload would 409).
let idemKey = "";
let lastPayload = "";

function next() {
  stepErrors.value = stepValidators[current.value]();
  if (stepErrors.value.length === 0 && !isLast.value) {
    router.push({ name: STEPS[current.value + 1].name });
    window.scrollTo(0, 0);
  }
}

function back() {
  stepErrors.value = [];
  serverErrors.value = [];
  if (current.value > 0) router.push({ name: STEPS[current.value - 1].name });
  window.scrollTo(0, 0);
}

async function submit() {
  stepErrors.value = stepValidators.flatMap((v) => v());
  if (stepErrors.value.length > 0) return;
  submitting.value = true;
  serverErrors.value = [];
  try {
    const body = buildSubmission(idemKey || uuid());
    const withoutKey = JSON.stringify({ ...body, idempotencyKey: "" });
    if (withoutKey !== lastPayload) {
      body.idempotencyKey = uuid();
      lastPayload = withoutKey;
    }
    idemKey = body.idempotencyKey;
    receipt.value = await submitEnrollment(body);
    resetDraft();
    clearStoredDraft();
    await router.push({ name: "submitted" });
  } catch (err) {
    if (err instanceof VerificationChallengeError) {
      // The draft lives in sessionStorage, so the reload the message
      // asks for re-runs the verification and restores every answer.
      serverErrors.value = [
        { path: "", message: t("validation.verificationExpired") },
      ];
    } else if (err instanceof SubmissionError && err.problem.errors) {
      serverErrors.value = err.problem.errors.map((e) => ({
        path: e.path,
        message: e.message,
        line: e.line,
      }));
    } else {
      serverErrors.value = [
        { path: "", message: t("validation.submitFailed") },
      ];
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <EnvironmentBanner v-if="!isProduction" />
  <GovBanner />

  <header class="usa-header usa-header--basic site-head">
    <div class="usa-navbar">
      <div class="usa-logo site-logo">
        <img class="site-seal" src="/cisa-seal.svg" alt="CISA seal" />
        <div>
          <em class="usa-logo__text">{{ t("app.title") }}</em>
          <span class="agency-name">{{ t("app.agency") }}</span>
        </div>
      </div>
      <LanguageSelector class="lang-toggle" />
    </div>
  </header>

  <div class="omb-bar">
    {{ t("app.omb", { number: OMB_CONTROL_NUMBER, date: OMB_EXPIRATION }) }}
  </div>

  <main v-if="onReceipt" class="wizard-main">
    <router-view />
  </main>

  <main v-else class="wizard-main">
    <StepIndicator
      :steps="STEPS.map((s) => t(s.labelKey))"
      :current="current"
    />

    <!-- novalidate: our validators own all messaging; the browser's
         built-in constraint popups (ASCII-only email, etc.) would
         pre-empt them with worse messages. -->
    <form
      class="usa-form usa-form--large"
      novalidate
      @submit.prevent="isLast ? submit() : next()"
    >
      <router-view />

      <div
        v-if="stepErrors.length"
        class="usa-alert usa-alert--error"
        role="alert"
      >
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
          {{ t("app.back") }}
        </button>
        <button type="submit" class="usa-button" :disabled="submitting">
          {{
            isLast
              ? submitting
                ? t("app.submitting")
                : t("app.submit")
              : t("app.next")
          }}
        </button>
      </div>
    </form>
  </main>

  <SiteFooter />

  <component :is="DevPanel" v-if="DevPanel" />
</template>
