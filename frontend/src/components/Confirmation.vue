<script setup lang="ts">
import { receipt } from '../lib/enrollment'
</script>

<template>
  <div v-if="receipt" class="confirmation">
    <div class="usa-alert usa-alert--success">
      <div class="usa-alert__body">
        <h1 class="usa-alert__heading">Enrollment received</h1>
        <p class="usa-alert__text">Your reference number:</p>
        <p class="refnum">{{ receipt.referenceNumber }}</p>
        <p class="usa-alert__text">
          Keep this number — it is how you reference this enrollment when
          contacting CISA. A confirmation of next steps will follow from
          the CyHy team.
        </p>
      </div>
    </div>
  </div>
</template>
