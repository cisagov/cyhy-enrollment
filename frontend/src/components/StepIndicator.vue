<script setup lang="ts">
defineProps<{ steps: string[]; current: number }>();
</script>

<template>
  <div
    class="usa-step-indicator usa-step-indicator--counters-sm"
    aria-label="Enrollment progress"
  >
    <ol class="usa-step-indicator__segments">
      <li
        v-for="(label, i) in steps"
        :key="label"
        class="usa-step-indicator__segment"
        :class="{
          'usa-step-indicator__segment--complete': i < current,
          'usa-step-indicator__segment--current': i === current,
        }"
        :aria-current="i === current ? 'step' : undefined"
      >
        <span class="usa-step-indicator__segment-label">{{ label }}</span>
      </li>
    </ol>
  </div>
</template>
