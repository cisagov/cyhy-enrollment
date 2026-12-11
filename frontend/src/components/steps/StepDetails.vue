<script setup lang="ts">
import { computed, reactive, useId, watchEffect } from 'vue'

import { parseAssets, type ParseResult } from '../../lib/assetValidation'
import { PASSWORD_DELIVERY_LABELS, SERVICES } from '../../lib/constants'
import { draft, scanDateBounds } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const uid = useId()
const selected = computed(() =>
  SERVICES.filter((s) => draft.selectedServices.includes(s.id)),
)
const bounds = scanDateBounds()
const verify = reactive<Record<string, ParseResult | null>>({})

function runVerify(id: string, kind: 'ip' | 'url' | 'domain', raw: string) {
  verify[id] = parseAssets(kind, raw)
}

// With a single selected service, POC assignment is implicit.
watchEffect(() => {
  if (draft.selectedServices.length === 1)
    for (const p of draft.technicalPocs) p.appliesTo = [...draft.selectedServices]
})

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

      <div class="usa-form-group">
        <label class="usa-label" :for="`${uid}-assets-${s.id}`">
          {{ s.assetLabel }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <p class="usa-hint">{{ s.assetHint }}</p>
        <textarea
          :id="`${uid}-assets-${s.id}`"
          v-model="draft.details[s.id].assetsRaw"
          class="usa-textarea"
          rows="4"
          @input="verify[s.id] = null"
        ></textarea>
      </div>
      <button
        type="button"
        class="usa-button usa-button--outline"
        @click="runVerify(s.id, s.assetKind, draft.details[s.id].assetsRaw)"
      >
        Verify format
      </button>
      <template v-if="verify[s.id]">
        <p v-if="verify[s.id]!.errors.length === 0" class="ok">
          ✓ {{ verify[s.id]!.entries.length }} asset(s) look valid.
        </p>
        <div v-else class="usa-alert usa-alert--error usa-alert--slim">
          <div class="usa-alert__body">
            <ul class="usa-list">
              <li v-for="e in verify[s.id]!.errors" :key="e.line">
                Line {{ e.line }}: {{ e.message }}
              </li>
            </ul>
          </div>
        </div>
      </template>

      <fieldset class="usa-fieldset scan-start">
        <legend class="usa-legend">When should scans begin?</legend>
        <div class="usa-radio">
          <input
            :id="`${uid}-start-now-${s.id}`"
            v-model="draft.details[s.id].scanOption"
            class="usa-radio__input"
            type="radio"
            value="right_away"
            :name="`start-${s.id}`"
          />
          <label class="usa-radio__label" :for="`${uid}-start-now-${s.id}`">Right away</label>
        </div>
        <div class="usa-radio">
          <input
            :id="`${uid}-start-date-${s.id}`"
            v-model="draft.details[s.id].scanOption"
            class="usa-radio__input"
            type="radio"
            value="specific_date"
            :name="`start-${s.id}`"
          />
          <label class="usa-radio__label" :for="`${uid}-start-date-${s.id}`">Specific date</label>
        </div>
        <input
          v-if="draft.details[s.id].scanOption === 'specific_date'"
          v-model="draft.details[s.id].scanDate"
          class="usa-input date-input"
          type="date"
          :min="bounds.min"
          :max="bounds.max"
          aria-label="Scan start date"
        />
      </fieldset>
    </div>

    <div class="card">
      <h3>Technical points of contact</h3>
      <p class="usa-hint">
        Who CISA coordinates with for service delivery (up to 3). A
        technical POC does not receive reports unless also listed for
        report distribution.
      </p>
      <div v-for="(p, i) in draft.technicalPocs" :key="i" class="poc">
        <div class="poc-head">
          <strong>POC {{ i + 1 }}</strong>
          <button type="button" class="usa-button usa-button--unstyled" @click="useMyInfo(i)">
            Use my information
          </button>
          <button
            v-if="draft.technicalPocs.length > 1"
            type="button"
            class="usa-button usa-button--unstyled danger"
            @click="draft.technicalPocs.splice(i, 1)"
          >
            Remove
          </button>
        </div>
        <div class="grid2">
          <FieldInput v-model="p.firstName" label="First name" required />
          <FieldInput v-model="p.lastName" label="Last name" required />
          <FieldInput v-model="p.jobTitle" label="Job title" />
          <FieldInput v-model="p.email" label="Email" type="email" format="email" required />
          <FieldInput v-model="p.phone" label="Phone" format="phone" required placeholder="555-555-0100" />
        </div>
        <fieldset v-if="draft.selectedServices.length > 1" class="usa-fieldset">
          <legend class="usa-legend">
            Applies to
            <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
          </legend>
          <div v-for="id in draft.selectedServices" :key="id" class="usa-checkbox checkbox-inline">
            <input
              :id="`${uid}-poc${i}-${id}`"
              v-model="p.appliesTo"
              class="usa-checkbox__input"
              type="checkbox"
              :value="id"
            />
            <label class="usa-checkbox__label" :for="`${uid}-poc${i}-${id}`">{{ id }}</label>
          </div>
        </fieldset>
        <p v-else class="usa-hint">Applies to {{ draft.selectedServices[0] }}</p>
      </div>
      <button
        v-if="draft.technicalPocs.length < 3"
        type="button"
        class="usa-button usa-button--outline"
        @click="addPoc"
      >
        + Add POC
      </button>
    </div>

    <div class="card">
      <h3>Report distribution</h3>
      <p class="usa-hint">
        Reports are delivered to a single address; we recommend a
        distribution list. This address applies to all selected services.
      </p>
      <FieldInput
        v-model="draft.distributionEmail"
        label="Distribution email"
        type="email"
        format="email"
        required
        placeholder="reports@agency.gov"
      />
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          How should report passwords be delivered?
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </legend>
        <div class="usa-radio">
          <input
            :id="`${uid}-pwd-poc`"
            v-model="draft.passwordDeliveryMethod"
            class="usa-radio__input"
            type="radio"
            value="technical_poc_email"
            name="pwd"
          />
          <label class="usa-radio__label" :for="`${uid}-pwd-poc`">
            {{ PASSWORD_DELIVERY_LABELS.technical_poc_email }}
          </label>
        </div>
        <div class="usa-radio">
          <input
            :id="`${uid}-pwd-distro`"
            v-model="draft.passwordDeliveryMethod"
            class="usa-radio__input"
            type="radio"
            value="distribution_email"
            name="pwd"
          />
          <label class="usa-radio__label" :for="`${uid}-pwd-distro`">
            {{ PASSWORD_DELIVERY_LABELS.distribution_email }}
          </label>
        </div>
      </fieldset>
    </div>
  </section>
</template>
