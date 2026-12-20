<script setup lang="ts">
import { useI18n } from "vue-i18n";

const { t } = useI18n({ useScope: "global" });
</script>

<template>
  <section :aria-label="t('testSite.label')">
    <div class="usa-alert usa-alert--warning test-site-alert">
      <div class="usa-alert__body">
        <h2 class="usa-alert__heading">{{ t("testSite.heading") }}</h2>
        <p class="usa-alert__text">{{ t("testSite.body") }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.test-site-alert {
  margin-top: 0;
}
</style>
