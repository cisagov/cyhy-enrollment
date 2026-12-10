<script setup lang="ts">
import { formatPhone } from '../lib/phone'

const props = defineProps<{
  label: string
  type?: string
  placeholder?: string
  required?: boolean
  autocomplete?: string
  format?: 'phone'
}>()

const model = defineModel<string>({ required: true })

// Explicit handler (not v-model) so the DOM is forced back to the
// formatted value even when formatting leaves the model unchanged.
function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  const value = props.format === 'phone' ? formatPhone(el.value) : el.value
  if (el.value !== value) el.value = value
  model.value = value
}
</script>

<template>
  <label class="field">
    <span class="field-label">
      {{ label }}<span v-if="required" class="req" aria-hidden="true">*</span>
    </span>
    <input
      :value="model"
      :type="format === 'phone' ? 'tel' : (type ?? 'text')"
      :placeholder="placeholder"
      :required="required"
      :autocomplete="autocomplete"
      @input="onInput"
      @change="onInput"
    />
  </label>
</template>
