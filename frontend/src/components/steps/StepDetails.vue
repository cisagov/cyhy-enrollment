<script setup lang="ts">
import { computed, reactive, useId, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { parseAssets, type ParseResult } from '../../lib/assetValidation'
import { SERVICES } from '../../lib/constants'
import { displayDate } from '../../lib/dates'
import { draft, scanDateBounds } from '../../lib/enrollment'
import FieldInput from '../FieldInput.vue'

const { t } = useI18n({ useScope: 'global' })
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
    <h2>{{ t('details.title') }}</h2>

    <div v-for="s in selected" :key="s.id" class="card">
      <h3>{{ t(`options.services.${s.id}.label`) }}</h3>

      <div class="usa-form-group">
        <label class="usa-label" :for="`${uid}-assets-${s.id}`">
          {{ t(`options.services.${s.id}.assetLabel`) }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <p class="usa-hint">{{ t(`options.services.${s.id}.assetHint`) }}</p>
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
        {{ t('details.verify') }}
      </button>
      <template v-if="verify[s.id]">
        <p v-if="verify[s.id]!.errors.length === 0" class="ok">
          {{ t('details.verifyOk', { n: verify[s.id]!.entries.length }, verify[s.id]!.entries.length) }}
        </p>
        <div v-else class="usa-alert usa-alert--error usa-alert--slim">
          <div class="usa-alert__body">
            <ul class="usa-list">
              <li v-for="e in verify[s.id]!.errors" :key="e.line">
                {{ t('details.line', { n: e.line, msg: e.message }) }}
              </li>
            </ul>
          </div>
        </div>
      </template>

      <fieldset class="usa-fieldset scan-start">
        <legend class="usa-legend">{{ t('details.scanLegend') }}</legend>
        <div class="usa-radio">
          <input
            :id="`${uid}-start-now-${s.id}`"
            v-model="draft.details[s.id].scanOption"
            class="usa-radio__input"
            type="radio"
            value="right_away"
            :name="`start-${s.id}`"
          />
          <label class="usa-radio__label" :for="`${uid}-start-now-${s.id}`">
            {{ t('details.rightAway') }}
          </label>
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
          <label class="usa-radio__label" :for="`${uid}-start-date-${s.id}`">
            {{ t('details.specificDate') }}
          </label>
        </div>
        <template v-if="draft.details[s.id].scanOption === 'specific_date'">
          <input
            v-model="draft.details[s.id].scanDate"
            class="usa-input date-input"
            type="date"
            :min="bounds.min"
            :max="bounds.max"
            :aria-label="t('details.scanDateAria')"
          />
          <p v-if="draft.details[s.id].scanDate" class="usa-hint date-echo">
            {{ displayDate(draft.details[s.id].scanDate) }}
          </p>
        </template>
      </fieldset>
    </div>

    <div class="card">
      <h3>{{ t('details.pocTitle') }}</h3>
      <p class="usa-hint">{{ t('details.pocHint') }}</p>
      <div v-for="(p, i) in draft.technicalPocs" :key="i" class="poc">
        <div class="poc-head">
          <strong>{{ t('details.poc', { n: i + 1 }) }}</strong>
          <button type="button" class="usa-button usa-button--unstyled" @click="useMyInfo(i)">
            {{ t('details.useMyInfo') }}
          </button>
          <button
            v-if="draft.technicalPocs.length > 1"
            type="button"
            class="usa-button usa-button--unstyled danger"
            @click="draft.technicalPocs.splice(i, 1)"
          >
            {{ t('details.remove') }}
          </button>
        </div>
        <div class="grid2">
          <FieldInput v-model="p.firstName" :label="t('start.firstName')" required />
          <FieldInput v-model="p.lastName" :label="t('start.lastName')" required />
          <FieldInput v-model="p.jobTitle" :label="t('details.jobTitle')" />
          <FieldInput v-model="p.email" :label="t('start.email')" type="email" format="email" required />
          <FieldInput v-model="p.phone" :label="t('start.phone')" format="phone" required placeholder="555-555-0100" />
        </div>
        <fieldset v-if="draft.selectedServices.length > 1" class="usa-fieldset">
          <legend class="usa-legend">
            {{ t('details.appliesTo') }}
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
        <p v-else class="usa-hint">
          {{ t('details.appliesToSingle', { service: draft.selectedServices[0] }) }}
        </p>
      </div>
      <button
        v-if="draft.technicalPocs.length < 3"
        type="button"
        class="usa-button usa-button--outline"
        @click="addPoc"
      >
        {{ t('details.addPoc') }}
      </button>
    </div>

    <div class="card">
      <h3>{{ t('details.distroTitle') }}</h3>
      <p class="usa-hint">{{ t('details.distroHint') }}</p>
      <FieldInput
        v-model="draft.distributionEmail"
        :label="t('details.distroEmail')"
        type="email"
        format="email"
        required
        placeholder="reports@agency.gov"
      />
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          {{ t('details.pwdLegend') }}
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
            {{ t('options.passwordDelivery.technical_poc_email') }}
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
            {{ t('options.passwordDelivery.distribution_email') }}
          </label>
        </div>
      </fieldset>
    </div>
  </section>
</template>
