<script setup lang="ts">
// Accessible info-icon disclosure per the requirements: pointer and
// keyboard operable, closable, focus returned to the trigger. A click
// popover rather than a hover tooltip -- hover excludes touch users and
// cannot hold links.
import { ref, useId } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n({ useScope: "global" });
const open = ref(false);
const panelId = useId();
const trigger = ref<HTMLButtonElement | null>(null);

function close() {
  if (!open.value) return;
  open.value = false;
  trigger.value?.focus();
}
</script>

<template>
  <span
    class="info-tip"
    @keydown.escape.stop="close"
    @focusout="
      (e: FocusEvent) => {
        const to = e.relatedTarget as Node | null;
        if (!to || !(e.currentTarget as Node).contains(to)) open = false;
      }
    "
  >
    <button
      ref="trigger"
      type="button"
      class="usa-button usa-button--unstyled info-tip__button"
      :aria-expanded="open"
      :aria-controls="panelId"
      :aria-label="t('common.moreInfo')"
      @click="open = !open"
    >
      <svg
        class="usa-icon app-icon"
        aria-hidden="true"
        focusable="false"
        width="18"
        height="18"
      >
        <use href="/uswds/img/sprite.svg#info_outline"></use>
      </svg>
    </button>
    <span v-show="open" :id="panelId" class="info-tip__panel" role="note">
      <slot />
    </span>
  </span>
</template>
