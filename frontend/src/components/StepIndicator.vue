<script setup lang="ts">
defineProps<{ steps: string[]; current: number }>()
</script>

<template>
  <ol class="stepper">
    <li
      v-for="(label, i) in steps"
      :key="label"
      :class="{ active: i === current, done: i < current }"
    >
      <span class="dot">{{ i < current ? '✓' : i + 1 }}</span>
      <span class="step-label">{{ label }}</span>
    </li>
  </ol>
</template>
