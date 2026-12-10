<script setup lang="ts">
import { computed, ref } from 'vue'

import { ACCEPTANCE_LETTER_TEXT, SERVICES } from '../../lib/constants'
import { draft } from '../../lib/enrollment'
import SignaturePad from '../SignaturePad.vue'

defineProps<{ serverErrors: Array<{ path: string; message: string; line?: number }> }>()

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
      ['Segment', draft.organization.customerSegment],
      ['Sector', draft.organization.sector],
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
      ['Password delivery', draft.passwordDeliveryMethod.replace(/_/g, ' ')],
    ],
  },
])
</script>

<template>
  <section>
    <h2>Review &amp; sign</h2>
    <p class="warn">
      Review carefully: changes cannot be made here after submission. To
      change a submitted enrollment, contact CyHy support.
    </p>

    <div v-for="s in sections" :key="s.id" class="accordion">
      <button
        type="button"
        class="accordion-head"
        :aria-expanded="open === s.id"
        @click="open = open === s.id ? '' : s.id"
      >
        {{ s.title }}
      </button>
      <dl v-show="open === s.id" class="accordion-body review">
        <template v-for="[k, v] in s.rows" :key="k">
          <dt>{{ k }}</dt>
          <dd>{{ v || '—' }}</dd>
        </template>
      </dl>
    </div>

    <div class="card">
      <h3>Acceptance letter</h3>
      <p class="hint">{{ ACCEPTANCE_LETTER_TEXT }}</p>
      <span class="field-label">Signature<span class="req">*</span></span>
      <label class="check inline">
        <input v-model="draft.signature.method" type="radio" value="typed" name="sig" />
        <span>Typed</span>
      </label>
      <label class="check inline">
        <input v-model="draft.signature.method" type="radio" value="drawn" name="sig" />
        <span>Drawn</span>
      </label>
      <label v-if="draft.signature.method === 'typed'" class="field">
        <span class="field-label">Full legal name<span class="req">*</span></span>
        <input v-model="draft.signature.typedName" type="text" />
      </label>
      <SignaturePad
        v-else
        @change="(d: string) => (draft.signature.drawnData = d)"
      />
    </div>

    <ul v-if="serverErrors.length" class="errors">
      <li v-for="(e, i) in serverErrors" :key="i">
        {{ e.path }}<template v-if="e.line"> (line {{ e.line }})</template>:
        {{ e.message }}
      </li>
    </ul>
  </section>
</template>
