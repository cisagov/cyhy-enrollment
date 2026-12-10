<script setup lang="ts">
// Placeholder shell; the enrollment wizard replaces this. It imports the
// typed client so the frontend fails to build if the contract drifts.
import type { EnrollmentReceipt } from './api/client'
import { ref } from 'vue'

const receipt = ref<EnrollmentReceipt | null>(null)
</script>

<template>
  <main>
    <h1>CyHy Enrollment</h1>
    <p>Enrollment form under construction.</p>
    <p v-if="receipt">Reference number: {{ receipt.referenceNumber }}</p>
  </main>
</template>
