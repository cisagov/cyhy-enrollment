<script setup lang="ts">
import {
  REPORTS_TIMEFRAME,
  SERVICE_START_TIMEFRAME,
  SUPPORT_EMAIL,
} from '../lib/constants'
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
          contacting CISA.
        </p>
      </div>
    </div>
    <div class="card next-steps">
      <h3>What happens next</h3>
      <ul class="usa-list">
        <li>
          CISA reviews your enrollment; services typically begin within
          {{ SERVICE_START_TIMEFRAME }} of completed sign-up.
        </li>
        <li>
          Your first reports arrive within {{ REPORTS_TIMEFRAME }} of the
          scanning start date. Report passwords are delivered separately
          through the delivery method you selected.
        </li>
        <li>
          Questions? Contact
          <a class="usa-link" :href="`mailto:${SUPPORT_EMAIL}`">{{ SUPPORT_EMAIL }}</a>
          and include your reference number.
        </li>
      </ul>
    </div>
  </div>
</template>
