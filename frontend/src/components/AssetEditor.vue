<script setup lang="ts">
// IDE-like asset entry: CodeMirror 6 with live lint diagnostics from the
// same tokenizer that feeds submission (red underline + hover tooltip +
// line numbers). The editor chunk is loaded lazily; until it arrives --
// or if it never does -- a plain textarea serves as the functional
// fallback, so the form never depends on CodeMirror to work.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { t } from "../i18n";
import {
  analyzeAssets,
  planIpMerge,
  tokenizeAssets,
  type AssetKind,
  type AssetToken,
  type AssetWarning,
} from "../lib/assetValidation";

const props = defineProps<{
  kind: AssetKind;
  placeholder?: string;
  ariaLabel?: string;
}>();
const model = defineModel<string>({ required: true });
const emit = defineEmits<{
  status: [tokens: AssetToken[], warnings: AssetWarning[]];
}>();

// Repeating-SVG squiggle (CodeMirror's own technique): identical in every
// browser, unlike native wavy text-decoration. Knobs: width = period,
// height + path = amplitude, stroke-width = weight.
const squiggle = (color: string) =>
  `url('data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="6" height="3"><path d="m0 3 l2 -2 l1 0 l2 2 l1 0" stroke="${color}" fill="none" stroke-width=".8"/></svg>`,
  )}')`;

const host = ref<HTMLElement | null>(null);
const editorReady = ref(false);
const tokens = ref<AssetToken[]>([]);
const warnings = ref<AssetWarning[]>([]);
const totalLines = ref(1);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let view: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let undoCommand: ((view: any) => boolean) | null = null;

function report(text: string) {
  const toks = tokenizeAssets(props.kind, text);
  const warns = analyzeAssets(props.kind, toks);
  tokens.value = toks;
  warnings.value = warns;
  totalLines.value = text.split("\n").length;
  emit("status", toks, warns);
  return { toks, warns };
}

const warningText = (w: AssetWarning) => t(`assetWarnings.${w.code}`, w.params);

/** Overview-ruler marks: errors (red), warnings (orange), info (blue). */
const marks = computed(() => {
  const out: Array<{
    key: string;
    line: number;
    from: number;
    to: number;
    title: string;
    cls: string;
  }> = [];
  for (const tok of tokens.value)
    if (tok.error !== undefined)
      out.push({
        key: `e${tok.from}`,
        line: tok.line,
        from: tok.from,
        to: tok.to,
        title: `${tok.raw}: ${tok.error}`,
        cls: "error",
      });
  for (const w of warnings.value) {
    const tok = tokens.value[w.index];
    out.push({
      key: `w${tok.from}:${w.code}`,
      line: tok.line,
      from: tok.from,
      to: tok.to,
      title: `${tok.raw}: ${warningText(w)}`,
      cls: w.severity,
    });
  }
  return out;
});

/** Move the cursor to a token (error-list click-jump) and focus. */
function select(from: number, to: number) {
  if (!view) return;
  view.dispatch({
    selection: { anchor: from, head: to },
    scrollIntoView: true,
  });
  view.focus();
}

/**
 * Merge duplicate/contained/overlapping IP entries in place as ONE
 * editor transaction (a single undo restores the original). Returns the
 * merge summary, or null when there is nothing to merge.
 */
function mergeIp(): { merged: number; into: number } | null {
  const text: string = view ? view.state.doc.toString() : model.value;
  const plan = planIpMerge(text);
  if (!plan) return null;
  if (view) {
    view.dispatch({ changes: plan.changes });
    view.focus();
  } else {
    // Textarea fallback: apply right-to-left on the string.
    let s = text;
    for (const c of [...plan.changes].sort((a, b) => b.from - a.from))
      s = s.slice(0, c.from) + c.insert + s.slice(c.to);
    model.value = s;
    report(s);
  }
  return { merged: plan.mergedCount, into: plan.resultCount };
}

/** Undo the last editor transaction (the merge). CM-backed mode only. */
function undoLast(): boolean {
  if (!view || !undoCommand) return false;
  const ok = undoCommand(view);
  view.focus();
  return ok;
}

const canUndo = () => view !== null;

defineExpose({ select, mergeIp, undoLast, canUndo });

onMounted(async () => {
  report(model.value);
  try {
    const [
      { EditorView, keymap, lineNumbers, placeholder },
      { linter, lintKeymap },
      { history, defaultKeymap, historyKeymap, undo },
    ] = await Promise.all([
      import("@codemirror/view"),
      import("@codemirror/lint"),
      import("@codemirror/commands"),
    ]);
    undoCommand = undo;

    const assetLinter = linter(
      (v: { state: { doc: { toString(): string } } }) => {
        const { toks, warns } = report(v.state.doc.toString());
        return [
          ...toks
            .filter((tok) => tok.error !== undefined)
            .map((tok) => ({
              from: tok.from,
              to: tok.to,
              severity: "error" as const,
              message: tok.error!,
            })),
          ...warns.map((w) => ({
            from: toks[w.index].from,
            to: toks[w.index].to,
            severity: w.severity,
            message: warningText(w),
          })),
        ];
      },
      { delay: 400 },
    );

    const theme = EditorView.theme({
      "&": {
        border: "1px solid #5c5c5c",
        borderRadius: "4px",
        backgroundColor: "#fff",
        fontSize: "0.95rem",
        maxHeight: "16rem",
      },
      ".cm-scroller": { overflow: "auto" },
      "&.cm-focused": { outline: "3px solid #83b4e3" },
      ".cm-content": {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        minHeight: "6.5rem",
        caretColor: "#1b1b1b",
      },
      ".cm-gutters": {
        backgroundColor: "#f0f0f0",
        color: "#5c5c5c",
        border: "none",
        borderRight: "1px solid #d9d9d9",
      },
      ".cm-lintRange-error": {
        backgroundImage: squiggle("#b50909"),
        paddingBottom: "2px",
      },
      ".cm-lintRange-warning": {
        backgroundImage: squiggle("#c05600"),
        paddingBottom: "2px",
      },
      ".cm-lintRange-info": {
        backgroundImage: squiggle("#0076d6"),
        paddingBottom: "2px",
      },
      ".cm-tooltip": {
        border: "1px solid #d9d9d9",
        backgroundColor: "#1b1b1b",
        color: "#fff",
        borderRadius: "4px",
        padding: "2px 6px",
      },
    });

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
          ? [EditorView.contentAttributes.of({ "aria-label": props.ariaLabel })]
          : []),
        assetLinter,
        theme,
        EditorView.updateListener.of(
          (u: {
            docChanged: boolean;
            state: { doc: { toString(): string } };
          }) => {
            if (u.docChanged) model.value = u.state.doc.toString();
          },
        ),
      ],
    });
    editorReady.value = true;
  } catch {
    // Dynamic import failed (offline chunk, etc.): the textarea fallback
    // below remains in service.
  }
});

// External writes (draft hydration, programmatic changes) sync in.
watch(model, (text) => {
  if (!view) return;
  const current = view.state.doc.toString();
  if (text !== current)
    view.dispatch({ changes: { from: 0, to: current.length, insert: text } });
});

function onFallbackInput(e: Event) {
  const text = (e.target as HTMLTextAreaElement).value;
  model.value = text;
  report(text);
}

onBeforeUnmount(() => view?.destroy());
</script>

<template>
  <div class="asset-editor" :class="{ 'asset-editor--ruled': editorReady }">
    <div v-show="editorReady" ref="host" class="asset-editor__host"></div>
    <div
      v-if="editorReady && marks.length > 0"
      class="asset-ruler"
      aria-hidden="true"
    >
      <button
        v-for="m in marks"
        :key="m.key"
        type="button"
        class="asset-ruler__mark"
        :class="`asset-ruler__mark--${m.cls}`"
        :style="{ top: `${((m.line - 1) / Math.max(totalLines, 1)) * 100}%` }"
        :title="m.title"
        tabindex="-1"
        @click="select(m.from, m.to)"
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
