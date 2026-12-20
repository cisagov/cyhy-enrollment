<script setup lang="ts">
// One icon from the USWDS sprite (public/uswds/img/sprite.svg, synced by
// npm run sync:uswds). Decorative only: always aria-hidden; pair it with
// visible text. Icon names: grep 'id=' in the sprite.
defineProps<{ icon: string }>();
</script>

<template>
  <svg class="usa-icon app-icon" aria-hidden="true" focusable="false">
    <use :href="`/uswds/img/sprite.svg#${icon}`"></use>
  </svg>
</template>
