<script setup lang="ts">
// Official government banner with the "Here's how you know" disclosure
// (pending federal website standard). Toggle is Vue-driven; no USWDS JS.
import { ref, useId } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n({ useScope: "global" });
const open = ref(false);
const contentId = useId();
</script>

<template>
  <section class="usa-banner" :aria-label="t('banner.official')">
    <div class="usa-accordion">
      <header
        class="usa-banner__header"
        :class="{ 'usa-banner__header--expanded': open }"
      >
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
            <p class="usa-banner__header-text">{{ t("banner.official") }}</p>
            <p class="usa-banner__header-action">{{ t("banner.how") }}</p>
          </div>
          <button
            type="button"
            class="usa-accordion__button usa-banner__button"
            :aria-expanded="open"
            :aria-controls="contentId"
            @click="open = !open"
          >
            <span class="usa-banner__button-text">{{ t("banner.how") }}</span>
          </button>
        </div>
      </header>
      <div
        v-show="open"
        :id="contentId"
        class="usa-banner__content usa-accordion__content"
      >
        <div class="grid-row grid-gap-lg banner-grid">
          <div class="usa-banner__guidance tablet:grid-col-6">
            <img
              class="usa-banner__icon usa-media-block__img"
              src="/uswds/img/icon-dot-gov.svg"
              role="img"
              alt=""
              aria-hidden="true"
            />
            <div class="usa-media-block__body">
              <p>
                <strong>{{ t("banner.dotgovTitle") }}</strong><br />
                <i18n-t scope="global" keypath="banner.dotgovBody">
                  <template #gov><strong>.gov</strong></template>
                </i18n-t>
              </p>
            </div>
          </div>
          <div class="usa-banner__guidance tablet:grid-col-6">
            <img
              class="usa-banner__icon usa-media-block__img"
              src="/uswds/img/icon-https.svg"
              role="img"
              alt=""
              aria-hidden="true"
            />
            <div class="usa-media-block__body">
              <p>
                <strong>{{ t("banner.httpsTitle") }}</strong><br />
                <i18n-t scope="global" keypath="banner.httpsBody">
                  <template #lock
                    ><strong>{{ t("banner.lock") }}</strong></template
                  >
                  <template #https><strong>https://</strong></template>
                </i18n-t>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
