<script setup lang="ts">
// IDE-like asset entry: CodeMirror 6 with live lint diagnostics from the
// same tokenizer that feeds submission (red underline + hover tooltip +
// line numbers). The editor chunk is loaded lazily; until it arrives --
// or if it never does -- a plain textarea serves as the functional
// fallback, so the form never depends on CodeMirror to work.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import {
  tokenizeAssets,
  type AssetKind,
  type AssetToken,
} from '../lib/assetValidation'

const props = defineProps<{
  kind: AssetKind
  placeholder?: string
  ariaLabel?: string
}>()
const model = defineModel<string>({ required: true })
const emit = defineEmits<{ status: [tokens: AssetToken[]] }>()

// Repeating-SVG squiggle (CodeMirror's own technique): identical in every
// browser, unlike native wavy text-decoration. Knobs: width = period,
// height + path = amplitude, stroke-width = weight.
const squiggle = (color: string) =>
  `url('data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="6" height="3"><path d="m0 3 l2 -2 l1 0 l2 2 l1 0" stroke="${color}" fill="none" stroke-width=".8"/></svg>`,
  )}')`

const host = ref<HTMLElement | null>(null)
const editorReady = ref(false)
const tokens = ref<AssetToken[]>([])
const totalLines = ref(1)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let view: any = null

function report(text: string) {
  const toks = tokenizeAssets(props.kind, text)
  tokens.value = toks
  totalLines.value = text.split('\n').length
  emit('status', toks)
}

/** Move the cursor to a token (error-list click-jump) and focus. */
function select(from: number, to: number) {
  if (!view) return
  view.dispatch({
    selection: { anchor: from, head: to },
    scrollIntoView: true,
  })
  view.focus()
}
defineExpose({ select })

onMounted(async () => {
  report(model.value)
  try {
    const [{ EditorView, keymap, lineNumbers, placeholder }, { linter, lintKeymap }, { history, defaultKeymap, historyKeymap }] =
      await Promise.all([
        import('@codemirror/view'),
        import('@codemirror/lint'),
        import('@codemirror/commands'),
      ])

    const assetLinter = linter(
      (v: { state: { doc: { toString(): string } } }) => {
        const text = v.state.doc.toString()
        const tokens = tokenizeAssets(props.kind, text)
        report(text)
        return tokens
          .filter((t) => t.error !== undefined)
          .map((t) => ({
            from: t.from,
            to: t.to,
            severity: 'error' as const,
            message: t.error!,
          }))
      },
      { delay: 400 },
    )

    const theme = EditorView.theme({
      '&': {
        border: '1px solid #5c5c5c',
        borderRadius: '4px',
        backgroundColor: '#fff',
        fontSize: '0.95rem',
        maxHeight: '16rem',
      },
      '.cm-scroller': { overflow: 'auto' },
      '&.cm-focused': { outline: '3px solid #83b4e3' },
      '.cm-content': {
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        minHeight: '6.5rem',
        caretColor: '#1b1b1b',
      },
      '.cm-gutters': {
        backgroundColor: '#f0f0f0',
        color: '#5c5c5c',
        border: 'none',
        borderRight: '1px solid #d9d9d9',
      },
      '.cm-lintRange-error': {
        backgroundImage: squiggle('#b50909'),
        paddingBottom: '2px',
      },
      '.cm-tooltip': {
        border: '1px solid #d9d9d9',
        backgroundColor: '#1b1b1b',
        color: '#fff',
        borderRadius: '4px',
        padding: '2px 6px',
      },
    })

    view = new EditorView({
      doc: model.value,
      parent: host.value!,
      extensions: [
        lineNumbers(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap, ...lintKeymap]),
        EditorView.lineWrapping,
        ...(props.placeholder ? [placeholder(props.placeholder)] : []),
        ...(props.ariaLabel
          ? [EditorView.contentAttributes.of({ 'aria-label': props.ariaLabel })]
          : []),
        assetLinter,
        theme,
        EditorView.updateListener.of((u: { docChanged: boolean; state: { doc: { toString(): string } } }) => {
          if (u.docChanged) model.value = u.state.doc.toString()
        }),
      ],
    })
    editorReady.value = true
  } catch {
    // Dynamic import failed (offline chunk, etc.): the textarea fallback
    // below remains in service.
  }
})

// External writes (draft hydration, programmatic changes) sync in.
watch(model, (text) => {
  if (!view) return
  const current = view.state.doc.toString()
  if (text !== current)
    view.dispatch({ changes: { from: 0, to: current.length, insert: text } })
})

function onFallbackInput(e: Event) {
  const text = (e.target as HTMLTextAreaElement).value
  model.value = text
  report(text)
}

onBeforeUnmount(() => view?.destroy())
</script>

<template>
  <div class="asset-editor" :class="{ 'asset-editor--ruled': editorReady }">
    <div v-show="editorReady" ref="host" class="asset-editor__host"></div>
    <div
      v-if="editorReady && tokens.some((t) => t.error !== undefined)"
      class="asset-ruler"
      aria-hidden="true"
    >
      <button
        v-for="tok in tokens.filter((t) => t.error !== undefined)"
        :key="tok.from"
        type="button"
        class="asset-ruler__mark"
        :style="{ top: `${((tok.line - 1) / Math.max(totalLines, 1)) * 100}%` }"
        :title="`${tok.raw}: ${tok.error}`"
        tabindex="-1"
        @click="select(tok.from, tok.to)"
      ></button>
    </div>
    <textarea
      v-if="!editorReady"
      class="usa-textarea"
      rows="4"
      :value="model"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      @input="onFallbackInput"
    ></textarea>
  </div>
</template>
