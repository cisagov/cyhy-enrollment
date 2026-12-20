<script setup lang="ts">
import { useI18n } from "vue-i18n";

import { SUPPORT_EMAIL } from "../lib/constants";
import { receipt } from "../lib/enrollment";

const { t } = useI18n({ useScope: "global" });
</script>

<template>
  <div v-if="receipt" class="confirmation">
    <div class="usa-alert usa-alert--success">
      <div class="usa-alert__body">
        <h1 class="usa-alert__heading">{{ t("confirm.received") }}</h1>
        <p class="usa-alert__text">{{ t("confirm.refIs") }}</p>
        <p class="refnum">{{ receipt.referenceNumber }}</p>
        <p class="usa-alert__text">{{ t("confirm.keep") }}</p>
      </div>
    </div>
    <div class="card next-steps">
      <h3>{{ t("confirm.nextTitle") }}</h3>
      <ul class="usa-list">
        <li>{{ t("confirm.review") }}</li>
        <li>{{ t("confirm.reports") }}</li>
        <li>
          <i18n-t scope="global" keypath="confirm.contact">
            <template #email>
              <a class="usa-link" :href="`mailto:${SUPPORT_EMAIL}`">{{
                SUPPORT_EMAIL
              }}</a>
            </template>
          </i18n-t>
        </li>
      </ul>
    </div>
  </div>
</template>
