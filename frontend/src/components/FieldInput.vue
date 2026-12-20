<script setup lang="ts">
import { useId } from "vue";

import { normalizeEmail } from "../lib/email";
import { formatPhone } from "../lib/phone";

const props = defineProps<{
  label: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  autocomplete?: string;
  format?: "phone" | "email";
}>();

const id = useId();
const model = defineModel<string>({ required: true });

// Explicit handler (not v-model) so the DOM is forced back to the
// formatted value even when formatting leaves the model unchanged.
function onInput(e: Event) {
  const el = e.target as HTMLInputElement;
  let value = el.value;
  if (props.format === "phone") value = formatPhone(value);
  // Email normalization (IDN domain -> punycode) only on commit/blur;
  // rewriting the domain while someone is still typing it is hostile.
  else if (props.format === "email" && e.type === "change")
    value = normalizeEmail(value);
  if (el.value !== value) el.value = value;
  model.value = value;
}
</script>

<template>
  <div class="usa-form-group">
    <label class="usa-label" :for="id">
      {{ label }}
      <abbr v-if="required" title="required" class="usa-hint usa-hint--required"
        >*</abbr
      >
    </label>
    <input
      :id="id"
      class="usa-input"
      :value="model"
      :type="format === 'phone' ? 'tel' : (type ?? 'text')"
      :placeholder="placeholder"
      :required="required"
      :autocomplete="autocomplete"
      @input="onInput"
      @change="onInput"
    />
  </div>
</template>
