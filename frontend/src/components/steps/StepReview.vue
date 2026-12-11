<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  employeeSizeLabelOf,
  passwordDeliveryLabelOf,
  sectorLabelOf,
  segmentLabelOf,
  serviceLabelOf,
} from '../../lib/constants'
import { displayDate } from '../../lib/dates'
import { draft, serverErrors } from '../../lib/enrollment'
import SignaturePad from '../SignaturePad.vue'

const { t, tm, rt } = useI18n({ useScope: 'global' })
const uid = useId()
const open = ref<string>('')
const sections = computed(() => [
  {
    id: 'submitter',
    title: t('review.sections.you'),
    rows: [
      [t('review.rows.name'), `${draft.submitter.firstName} ${draft.submitter.lastName}`],
      [t('review.rows.email'), draft.submitter.email],
      [t('review.rows.phone'), draft.submitter.phone],
    ],
  },
  {
    id: 'organization',
    title: t('review.sections.org'),
    rows: [
      [t('review.rows.name'), draft.organization.name],
      [t('review.rows.website'), draft.organization.website],
      [t('review.rows.employees'), employeeSizeLabelOf(draft.organization.employeeSize)],
      [t('review.rows.segment'), segmentLabelOf(draft.organization.customerSegment)],
      [
        t('review.rows.sector'),
        sectorLabelOf(draft.organization.sector) +
          (draft.organization.sector === 'other' &&
          draft.organization.sectorOtherDescription
            ? ` - ${draft.organization.sectorOtherDescription}`
            : ''),
      ],
      [
        t('review.rows.hq'),
        [
          draft.organization.address.line1,
          draft.organization.address.city,
          draft.organization.address.stateTerritory,
          draft.organization.address.zipPostal,
        ].filter(Boolean).join(', '),
      ],
    ],
  },
  ...draft.selectedServices.map((id) => ({
    id: `svc-${id}`,
    title: serviceLabelOf(id),
    rows: [
      [
        t('review.rows.scanStart'),
        draft.details[id].scanOption === 'right_away'
          ? t('details.rightAway')
          : displayDate(draft.details[id].scanDate),
      ],
      [t('review.rows.assets'), draft.details[id].assetsRaw],
    ] as Array<[string, string]>,
  })),
  {
    id: 'contacts',
    title: t('review.sections.contacts'),
    rows: [
      ...draft.technicalPocs.map((p, i): [string, string] => [
        t('review.rows.tpoc', { n: i + 1 }),
        `${p.firstName} ${p.lastName} <${p.email}> (${p.appliesTo.join(', ')})`,
      ]),
      [t('review.rows.distro'), draft.distributionEmail],
      [t('review.rows.pwd'), passwordDeliveryLabelOf(draft.passwordDeliveryMethod)],
    ],
  },
])
</script>

<template>
  <section>
    <h2>{{ t('review.title') }}</h2>
    <div class="usa-alert usa-alert--warning usa-alert--slim">
      <div class="usa-alert__body">
        <p class="usa-alert__text">{{ t('review.warning') }}</p>
      </div>
    </div>

    <div class="card">
      <h3>{{ t('review.letterTitle') }}</h3>
      <div class="letter usa-prose">
        <p>{{ t('letter.intro') }}</p>
        <ul>
          <li v-for="(term, i) in tm('letter.terms')" :key="i">{{ rt(term) }}</li>
        </ul>
        <p>{{ t('letter.closing') }}</p>
      </div>
    </div>

    <div class="usa-accordion usa-accordion--bordered review-accordion">
      <template v-for="s in sections" :key="s.id">
        <h4 class="usa-accordion__heading">
          <button
            type="button"
            class="usa-accordion__button"
            :aria-expanded="open === s.id"
            @click="open = open === s.id ? '' : s.id"
          >
            {{ s.title }}
          </button>
        </h4>
        <div v-show="open === s.id" class="usa-accordion__content">
          <dl class="review">
            <template v-for="[k, v] in s.rows" :key="k">
              <dt>{{ k }}</dt>
              <dd>{{ v || '-' }}</dd>
            </template>
          </dl>
        </div>
      </template>
    </div>

    <div class="card">
      <h3>{{ t('review.signTitle') }}</h3>
      <p class="usa-hint">{{ t('review.signHint') }}</p>
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          {{ t('review.signature') }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </legend>
        <div class="usa-radio checkbox-inline">
          <input
            :id="`${uid}-sig-typed`"
            v-model="draft.signature.method"
            class="usa-radio__input"
            type="radio"
            value="typed"
            name="sig"
          />
          <label class="usa-radio__label" :for="`${uid}-sig-typed`">
            {{ t('review.typed') }}
          </label>
        </div>
        <div class="usa-radio checkbox-inline">
          <input
            :id="`${uid}-sig-drawn`"
            v-model="draft.signature.method"
            class="usa-radio__input"
            type="radio"
            value="drawn"
            name="sig"
          />
          <label class="usa-radio__label" :for="`${uid}-sig-drawn`">
            {{ t('review.drawn') }}
          </label>
        </div>
      </fieldset>
      <div v-if="draft.signature.method === 'typed'" class="usa-form-group">
        <label class="usa-label" :for="`${uid}-sig-name`">
          {{ t('review.fullLegalName') }}
          <abbr title="required" class="usa-hint usa-hint--required">*</abbr>
        </label>
        <input :id="`${uid}-sig-name`" v-model="draft.signature.typedName" class="usa-input" type="text" />
      </div>
      <SignaturePad
        v-else
        :value="draft.signature.drawnData"
        @change="(d: string) => (draft.signature.drawnData = d)"
      />
    </div>

    <div v-if="serverErrors.length" class="usa-alert usa-alert--error">
      <div class="usa-alert__body">
        <ul class="usa-list">
          <li v-for="(e, i) in serverErrors" :key="i">
            {{ e.path }}<template v-if="e.line"> (line {{ e.line }})</template>:
            {{ e.message }}
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
