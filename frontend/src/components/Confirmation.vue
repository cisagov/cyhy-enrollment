<script setup lang="ts">
import { receipt } from '../lib/enrollment'
</script>

<template>
  <div v-if="receipt" class="confirmation">
    <h1>Enrollment received</h1>
    <p>Your reference number:</p>
    <p class="refnum">{{ receipt.referenceNumber }}</p>
    <p>
      Keep this number — it is how you reference this enrollment when
      contacting CISA. A confirmation of next steps will follow from the
      CyHy team.
    </p>
  </div>
</template>
