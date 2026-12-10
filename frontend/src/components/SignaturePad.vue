<script setup lang="ts">
// Minimal pointer-events signature canvas; emits a PNG data: URL.
import { onMounted, ref } from 'vue'

const emit = defineEmits<{ change: [dataUrl: string] }>()
const canvas = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let drawing = false
let drew = false

onMounted(() => {
  const c = canvas.value!
  c.width = c.offsetWidth * devicePixelRatio
  c.height = c.offsetHeight * devicePixelRatio
  ctx = c.getContext('2d')!
  ctx.scale(devicePixelRatio, devicePixelRatio)
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#1b1b1b'
})

function pos(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

function start(e: PointerEvent) {
  drawing = true
  canvas.value!.setPointerCapture(e.pointerId)
  const { x, y } = pos(e)
  ctx!.beginPath()
  ctx!.moveTo(x, y)
}

function move(e: PointerEvent) {
  if (!drawing) return
  const { x, y } = pos(e)
  ctx!.lineTo(x, y)
  ctx!.stroke()
  drew = true
}

function end() {
  if (!drawing) return
  drawing = false
  if (drew) emit('change', canvas.value!.toDataURL('image/png'))
}

function clear() {
  const c = canvas.value!
  ctx!.clearRect(0, 0, c.width, c.height)
  drew = false
  emit('change', '')
}
</script>

<template>
  <div class="sigpad">
    <canvas
      ref="canvas"
      aria-label="Signature pad"
      @pointerdown="start"
      @pointermove="move"
      @pointerup="end"
      @pointerleave="end"
    ></canvas>
    <button type="button" class="link" @click="clear">Clear signature</button>
  </div>
</template>
