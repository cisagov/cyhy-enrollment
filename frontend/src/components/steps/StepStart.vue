<script setup lang="ts">
import { useId } from "vue";
import { useI18n } from "vue-i18n";

import { draft } from "../../lib/enrollment";
import FieldInput from "../FieldInput.vue";

const { t, tm, rt } = useI18n({ useScope: "global" });
const attestId = useId();
</script>

<template>
  <section>
    <h2>{{ t("start.title") }}</h2>
    <p class="usa-intro">{{ t("start.intro") }}</p>

    <div class="card">
      <h3>{{ t("start.expectTitle") }}</h3>
      <p>{{ t("start.expectBody") }}</p>
    </div>

    <div class="card">
      <h3>{{ t("start.readyTitle") }}</h3>
      <ul class="usa-list ready-list">
        <li v-for="(item, i) in tm('start.ready')" :key="i">{{ rt(item) }}</li>
      </ul>
    </div>

    <div class="card">
      <h3>{{ t("start.yourInfo") }}</h3>
      <p class="usa-hint">{{ t("start.yourInfoHint") }}</p>
      <div class="grid2">
        <FieldInput
          v-model="draft.submitter.firstName"
          :label="t('start.firstName')"
          required
          autocomplete="given-name"
        />
        <FieldInput
          v-model="draft.submitter.lastName"
          :label="t('start.lastName')"
          required
          autocomplete="family-name"
        />
        <FieldInput
          v-model="draft.submitter.jobTitle"
          :label="t('start.jobTitle')"
          required
          autocomplete="organization-title"
        />
        <FieldInput
          v-model="draft.submitter.email"
          :label="t('start.email')"
          type="email"
          format="email"
          required
          :placeholder="t('start.emailPlaceholder')"
          autocomplete="email"
        />
        <FieldInput
          v-model="draft.submitter.phone"
          :label="t('start.phone')"
          format="phone"
          required
          placeholder="555-555-0100"
          autocomplete="tel"
        />
      </div>
    </div>

    <div class="card">
      <h3>{{ t("start.authTitle") }}</h3>
      <div class="usa-checkbox">
        <input
          :id="attestId"
          v-model="draft.attestationConfirmed"
          class="usa-checkbox__input"
          type="checkbox"
        />
        <label class="usa-checkbox__label" :for="attestId">
          {{ t("start.attestation") }}
        </label>
      </div>
      <p class="usa-hint">
        <i18n-t scope="global" keypath="start.authHelp">
          <template #link>
            <a
              class="usa-link"
              href="https://www.cisa.gov/cyber-hygiene-services"
              >{{ t("start.authHelpLink") }}</a
            >
          </template>
        </i18n-t>
      </p>
    </div>
  </section>
</template>
