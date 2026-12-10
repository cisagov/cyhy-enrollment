<script setup lang="ts">
defineProps<{
  label: string
  type?: string
  placeholder?: string
  required?: boolean
  autocomplete?: string
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label class="field">
    <span class="field-label">
      {{ label }}<span v-if="required" class="req" aria-hidden="true">*</span>
    </span>
    <input
      v-model="model"
      :type="type ?? 'text'"
      :placeholder="placeholder"
      :required="required"
      :autocomplete="autocomplete"
    />
  </label>
</template>
