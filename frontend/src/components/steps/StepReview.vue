<script setup lang="ts">
import { computed, ref, useId } from 'vue'

import {
  ACCEPTANCE_LETTER,
  PASSWORD_DELIVERY_LABELS,
  SERVICES,
  employeeSizeLabelOf,
  sectorLabelOf,
  segmentLabelOf,
} from '../../lib/constants'
import { draft, serverErrors } from '../../lib/enrollment'
import SignaturePad from '../SignaturePad.vue'

const uid = useId()
const open = ref<string>('')
const sections = computed(() => [
  {
    id: 'submitter',
    title: 'Your information',
    rows: [
      ['Name', `${draft.submitter.firstName} ${draft.submitter.lastName}`],
      ['Email', draft.submitter.email],
      ['Phone', draft.submitter.phone],
    ],
  },
  {
    id: 'organization',
    title: 'Organization',
    rows: [
      ['Name', draft.organization.name],
      ['Website', draft.organization.website],
      ['Employees', employeeSizeLabelOf(draft.organization.employeeSize)],
      ['Segment', segmentLabelOf(draft.organization.customerSegment)],
      [
        'Sector',
        sectorLabelOf(draft.organization.sector) +
          (draft.organization.sector === 'other' &&
          draft.organization.sectorOtherDescription
            ? ` — ${draft.organization.sectorOtherDescription}`
            : ''),
      ],
      [
        'HQ address',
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
    title: SERVICES.find((s) => s.id === id)!.label,
    rows: [
      [
        'Scan start',
        draft.details[id].scanOption === 'right_away'
          ? 'Right away'
          : draft.details[id].scanDate,
      ],
      ['Assets', draft.details[id].assetsRaw],
    ] as Array<[string, string]>,
  })),
  {
    id: 'contacts',
    title: 'Contacts',
    rows: [
      ...draft.technicalPocs.map((p, i): [string, string] => [
        `Technical POC ${i + 1}`,
        `${p.firstName} ${p.lastName} <${p.email}> (${p.appliesTo.join(', ')})`,
      ]),
      ['Distribution email', draft.distributionEmail],
      [
        'Password delivery',
        PASSWORD_DELIVERY_LABELS[draft.passwordDeliveryMethod] ??
          draft.passwordDeliveryMethod,
      ],
    ],
  },
])
</script>

<template>
  <section>
    <h2>Review &amp; sign</h2>
    <div class="usa-alert usa-alert--warning usa-alert--slim">
      <div class="usa-alert__body">
        <p class="usa-alert__text">
          Review carefully: changes cannot be made here after submission.
          To change a submitted enrollment, contact CyHy support.
        </p>
      </div>
    </div>

    <div class="card">
      <h3>Acceptance letter</h3>
      <div class="letter usa-prose">
        <p>{{ ACCEPTANCE_LETTER.intro }}</p>
        <ul>
          <li v-for="(term, i) in ACCEPTANCE_LETTER.terms" :key="i">
            {{ term }}
          </li>
        </ul>
        <p>{{ ACCEPTANCE_LETTER.closing }}</p>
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
              <dd>{{ v || '—' }}</dd>
            </template>
          </dl>
        </div>
      </template>
    </div>

    <div class="card">
      <h3>Sign</h3>
      <p class="usa-hint">
        Your signature executes the acceptance letter above on behalf of
        your organization.
      </p>
      <fieldset class="usa-fieldset">
        <legend class="usa-legend">
          Signature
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
          <label class="usa-radio__label" :for="`${uid}-sig-typed`">Typed</label>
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
          <label class="usa-radio__label" :for="`${uid}-sig-drawn`">Drawn</label>
        </div>
      </fieldset>
      <div v-if="draft.signature.method === 'typed'" class="usa-form-group">
        <label class="usa-label" :for="`${uid}-sig-name`">
          Full legal name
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
