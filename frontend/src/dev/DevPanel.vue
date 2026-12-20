<script setup lang="ts">
// Dev-only fixture panel. App.vue imports this component inside an
// import.meta.env.DEV branch, so this chunk (and fixtures.ts with it) is
// statically eliminated from production builds. English-only on purpose:
// nothing here may leak into the catalogs or the shipped UI.
import { ref } from "vue";
import { useRouter } from "vue-router";

import { clearStoredDraft, resetDraft } from "../lib/enrollment";
import {
  fillAssetErrors,
  fillAssetWarnings,
  fillHuge,
  fillValid,
} from "./fixtures";

const open = ref(false);
const router = useRouter();

function clear() {
  resetDraft();
  clearStoredDraft();
  router.push({ name: "start" });
}

function review() {
  // The router guard clamps to the furthest valid step, so this is safe
  // to press at any time; after "Fill valid" it goes all the way.
  router.push({ name: "review" });
}
</script>

<template>
  <div class="dev-panel" :class="{ 'dev-panel--open': open }">
    <button
      type="button"
      class="dev-panel__toggle"
      :title="open ? 'Hide dev tools' : 'Dev tools (dev build only)'"
      @click="open = !open"
    >
      🛠<span v-if="open"> dev</span>
    </button>
    <div v-if="open" class="dev-panel__body">
      <button type="button" @click="fillValid()">Fill valid</button>
      <button
        type="button"
        @click="fillValid({ services: ['VS', 'WAS', 'DS'] })"
      >
        Fill valid (all services)
      </button>
      <button type="button" @click="fillAssetErrors()">
        Fill asset errors
      </button>
      <button type="button" @click="fillAssetWarnings()">
        Fill asset warnings
      </button>
      <button type="button" @click="fillHuge()">2000-line paste</button>
      <button type="button" @click="review">Jump to review</button>
      <button type="button" class="dev-panel__danger" @click="clear">
        Clear draft
      </button>
    </div>
  </div>
</template>

<style scoped>
.dev-panel {
  position: fixed;
  right: 0.75rem;
  bottom: 0.75rem;
  z-index: 300; /* above the language menu (200) */
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
}
.dev-panel__toggle {
  border: 1px dashed #b50909;
  border-radius: 4px;
  background: #fff8f8;
  padding: 0.2rem 0.45rem;
  cursor: pointer;
  opacity: 0.6;
}
.dev-panel--open .dev-panel__toggle,
.dev-panel__toggle:hover {
  opacity: 1;
}
.dev-panel__body {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  border: 1px dashed #b50909;
  border-radius: 4px;
  background: #fff8f8;
  padding: 0.5rem;
}
.dev-panel__body button {
  border: 1px solid #5c5c5c;
  border-radius: 3px;
  background: #fff;
  padding: 0.25rem 0.5rem;
  cursor: pointer;
  text-align: left;
  font: inherit;
}
.dev-panel__body button:hover {
  background: #f0f0f0;
}
.dev-panel__danger {
  color: #b50909;
}
</style>
