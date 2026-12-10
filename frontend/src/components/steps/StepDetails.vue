<script setup lang="ts">
import { computed, reactive, watchEffect } from 'vue'

import { parseAssets, type ParseResult } from '../../lib/assetValidation'
import { SERVICES } from '../../lib/constants'
import { draft, scanDateBounds } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const selected = computed(() =>
  SERVICES.filter((s) => draft.selectedServices.includes(s.id)),
)

// With a single selected service, POC assignment is implicit.
watchEffect(() => {
  if (draft.selectedServices.length === 1)
    for (const p of draft.technicalPocs) p.appliesTo = [...draft.selectedServices]
})
const bounds = scanDateBounds()
const verify = reactive<Record<string, ParseResult | null>>({})

function runVerify(id: string, kind: 'ipv4' | 'url' | 'domain', raw: string) {
  verify[id] = parseAssets(kind, raw)
}

function addPoc() {
  if (draft.technicalPocs.length < 3)
    draft.technicalPocs.push({
      firstName: '', lastName: '', jobTitle: '', email: '', phone: '',
      appliesTo: [...draft.selectedServices],
    })
}

function useMyInfo(i: number) {
  const p = draft.technicalPocs[i]
  Object.assign(p, {
    firstName: draft.submitter.firstName,
    lastName: draft.submitter.lastName,
    email: draft.submitter.email,
    phone: draft.submitter.phone,
  })
}
</script>

<template>
  <section>
    <h2>Service details</h2>

    <div v-for="s in selected" :key="s.id" class="card">
      <h3>{{ s.label }}</h3>

      <label class="field">
        <span class="field-label">{{ s.assetLabel }}<span class="req">*</span></span>
        <textarea
          v-model="draft.details[s.id].assetsRaw"
          rows="4"
          :placeholder="s.assetHint"
          @input="verify[s.id] = null"
        ></textarea>
      </label>
      <button
        type="button"
        class="secondary"
        @click="runVerify(s.id, s.assetKind, draft.details[s.id].assetsRaw)"
      >
        Verify format
      </button>
      <template v-if="verify[s.id]">
        <p v-if="verify[s.id]!.errors.length === 0" class="ok">
          ✓ {{ verify[s.id]!.entries.length }} asset(s) look valid.
        </p>
        <ul v-else class="errors">
          <li v-for="e in verify[s.id]!.errors" :key="e.line">
            Line {{ e.line }}: {{ e.message }}
          </li>
        </ul>
      </template>

      <div class="scan-start">
        <span class="field-label">When should scans begin?</span>
        <label class="check">
          <input v-model="draft.details[s.id].scanOption" type="radio" value="right_away" :name="`start-${s.id}`" />
          <span>Right away</span>
        </label>
        <label class="check">
          <input v-model="draft.details[s.id].scanOption" type="radio" value="specific_date" :name="`start-${s.id}`" />
          <span>Specific date</span>
        </label>
        <input
          v-if="draft.details[s.id].scanOption === 'specific_date'"
          v-model="draft.details[s.id].scanDate"
          type="date"
          :min="bounds.min"
          :max="bounds.max"
        />
      </div>
    </div>

    <div class="card">
      <h3>Technical points of contact</h3>
      <p class="hint">
        Who CISA coordinates with for service delivery (up to 3). A
        technical POC does not receive reports unless also listed for
        report distribution.
      </p>
      <div v-for="(p, i) in draft.technicalPocs" :key="i" class="poc">
        <div class="poc-head">
          <strong>POC {{ i + 1 }}</strong>
          <button type="button" class="link" @click="useMyInfo(i)">
            Use my information
          </button>
          <button
            v-if="draft.technicalPocs.length > 1"
            type="button"
            class="link danger"
            @click="draft.technicalPocs.splice(i, 1)"
          >
            Remove
          </button>
        </div>
        <div class="grid2">
          <FieldInput v-model="p.firstName" label="First name" required />
          <FieldInput v-model="p.lastName" label="Last name" required />
          <FieldInput v-model="p.jobTitle" label="Job title" />
          <FieldInput v-model="p.email" label="Email" type="email" required />
          <FieldInput v-model="p.phone" label="Phone" format="phone" required placeholder="555-555-0100" />
        </div>
        <div v-if="draft.selectedServices.length > 1" class="applies">
          <span class="field-label">Applies to<span class="req">*</span></span>
          <label v-for="id in draft.selectedServices" :key="id" class="check inline">
            <input v-model="p.appliesTo" type="checkbox" :value="id" />
            <span>{{ id }}</span>
          </label>
        </div>
        <div v-else class="applies hint">
          Applies to {{ draft.selectedServices[0] }}
        </div>
      </div>
      <button
        v-if="draft.technicalPocs.length < 3"
        type="button"
        class="secondary"
        @click="addPoc"
      >
        + Add POC
      </button>
    </div>

    <div class="card">
      <h3>Report distribution</h3>
      <p class="hint">
        Reports are delivered to a single address; we recommend a
        distribution list. This address applies to all selected services.
      </p>
      <FieldInput
        v-model="draft.distributionEmail"
        label="Distribution email"
        type="email"
        required
        placeholder="reports@agency.gov"
      />
      <span class="field-label">How should report passwords be delivered?<span class="req">*</span></span>
      <label class="check">
        <input v-model="draft.passwordDeliveryMethod" type="radio" value="technical_poc_email" name="pwd" />
        <span>Technical point of contact email</span>
      </label>
      <label class="check">
        <input v-model="draft.passwordDeliveryMethod" type="radio" value="distribution_email" name="pwd" />
        <span>Distribution email</span>
      </label>
    </div>
  </section>
</template>
