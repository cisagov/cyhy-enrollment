<script setup lang="ts">
import { useId } from "vue";
import { useI18n } from "vue-i18n";

import { SERVICES } from "../../lib/constants";
import { draft, dsEligible, toggleService } from "../../lib/enrollment";

const { t } = useI18n({ useScope: "global" });
const uid = useId();
</script>

<template>
  <section>
    <h2>{{ t("servicesPage.title") }}</h2>
    <p>{{ t("servicesPage.intro") }}</p>
    <template v-for="s in SERVICES" :key="s.id">
      <div
        v-if="s.id !== 'DS' || dsEligible"
        class="usa-checkbox"
        :class="`svc-tile--${s.id}`"
      >
        <input
          :id="`${uid}-${s.id}`"
          class="usa-checkbox__input usa-checkbox__input--tile"
          type="checkbox"
          :checked="draft.selectedServices.includes(s.id)"
          @change="toggleService(s.id)"
        />
        <label class="usa-checkbox__label" :for="`${uid}-${s.id}`">
          {{ t(`options.services.${s.id}.label`) }}
          <span v-if="s.id === 'DS'" class="usa-tag usa-tag--new">
            {{ t("servicesPage.new") }}
          </span>
          <span class="usa-checkbox__label-description">
            {{ t(`options.services.${s.id}.description`) }}
          </span>
        </label>
      </div>
    </template>
    <p v-if="!dsEligible" class="usa-hint">{{ t("servicesPage.dsHidden") }}</p>
  </section>
</template>
