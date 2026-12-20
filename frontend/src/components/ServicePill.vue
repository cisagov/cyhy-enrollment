<script setup lang="ts">
// Colored service pill: the service color language (VS blue, WAS green,
// DS violet) in its most explicit form. Shows the short id; full label
// on hover via title.
import { serviceLabelOf, type ServiceId } from "../lib/constants";

defineProps<{ service: ServiceId }>();
</script>

<template>
  <span
    class="svc-pill"
    :class="`svc-pill--${service}`"
    :title="serviceLabelOf(service)"
  >
    {{ service }}
  </span>
</template>
