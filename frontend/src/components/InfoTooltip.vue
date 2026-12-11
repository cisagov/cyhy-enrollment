<script setup lang="ts">
// Accessible info-icon disclosure per the requirements: pointer and
// keyboard operable, closable, focus returned to the trigger. A click
// popover rather than a hover tooltip -- hover excludes touch users and
// cannot hold links.
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n({ useScope: 'global' })
const open = ref(false)
const panelId = useId()
const trigger = ref<HTMLButtonElement | null>(null)

function close() {
  if (!open.value) return
  open.value = false
  trigger.value?.focus()
}
</script>

<template>
  <span class="info-tip" @keydown.escape.stop="close" @focusout="(e: FocusEvent) => {
    const to = e.relatedTarget as Node | null
    if (!to || !(e.currentTarget as Node).contains(to)) open = false
  }">
    <button
      ref="trigger"
      type="button"
      class="usa-button usa-button--unstyled info-tip__button"
      :aria-expanded="open"
      :aria-controls="panelId"
      :aria-label="t('common.moreInfo')"
      @click="open = !open"
    >
      <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" stroke-width="1.6" />
        <rect x="9.1" y="8.4" width="1.8" height="6" rx="0.9" fill="currentColor" />
        <circle cx="10" cy="5.6" r="1.15" fill="currentColor" />
      </svg>
    </button>
    <span v-show="open" :id="panelId" class="info-tip__panel" role="note">
      <slot />
    </span>
  </span>
</template>
