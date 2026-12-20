<script setup lang="ts">
// USWDS language-selector patterns: with exactly two languages, a single
// button labeled in the OTHER language (so a lost reader can find their
// own); with three or more, a menu listing every language in itself.
// The switch is automatic on LOCALES length -- adding a locale to i18n.ts
// changes the pattern without touching this component.
import { computed, ref } from "vue";

import {
  LOCALES,
  LOCALE_NAMES,
  currentLocale,
  setLocale,
  type Locale,
} from "../i18n";
import UsaIcon from "./UsaIcon.vue";

const isPair = (LOCALES as readonly string[]).length === 2;
const open = ref(false);
const other = computed<Locale>(
  () => LOCALES.find((l) => l !== currentLocale()) ?? "en",
);

function choose(locale: Locale) {
  setLocale(locale);
  open.value = false;
}
</script>

<template>
  <button
    v-if="isPair"
    type="button"
    class="usa-button usa-button--unstyled"
    :lang="other"
    @click="choose(other)"
  >
    {{ LOCALE_NAMES[other] }}
  </button>

  <div
    v-else
    class="lang-menu"
    @keydown.escape.stop="open = false"
    @focusout="
      (e: FocusEvent) => {
        const to = e.relatedTarget as Node | null;
        if (!to || !(e.currentTarget as Node).contains(to)) open = false;
      }
    "
  >
    <button
      type="button"
      class="usa-button usa-button--unstyled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="open = !open"
    >
      <UsaIcon icon="language" />
      {{ LOCALE_NAMES[currentLocale()] }}
      <UsaIcon icon="expand_more" />
    </button>
    <ul v-show="open" class="lang-menu__list" role="listbox">
      <li v-for="l in LOCALES" :key="l">
        <button
          type="button"
          class="usa-button usa-button--unstyled"
          role="option"
          :aria-selected="l === currentLocale()"
          :lang="l"
          @click="choose(l)"
        >
          {{ LOCALE_NAMES[l] }}
        </button>
      </li>
    </ul>
  </div>
</template>
