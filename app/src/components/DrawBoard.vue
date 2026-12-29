<script setup>
// 画布（PLAN-画甲骨文 §3.3）：看今字，画它的甲骨形。
//
// - 指针事件统一鼠标与触摸；touch-action: none 防止页面跟着滚
// - 一笔 = 按下 → 移动 → 抬起；撤销保留最近 10 笔，逐笔回退
// - 三档底纹：临摹 = 目标字形原图垫底照描；描红 = 淡底纹；自由画 = 空白
// - 点列实时采样（move 节流交给浏览器帧率），笔画数据交父组件判定
// - down 里 setPointerCapture：手指划出画布仍算同一笔（P2-07）
// - canvas 可聚焦，方向键移动笔尖 + 空格/回车落笔收笔，键盘也能画（P2-07）
import { ref, watch, onMounted } from 'vue'
import { CANVAS } from '../logic/draw.mjs'

const props = defineProps({
  glyphUrl: { type: String, required: true }, // 渲染字形（底纹用）
  level: { type: String, required: true }, // trace | copy | free
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['submit', 'change', 'glyph-error'])

const canvas = ref(null)
const strokes = ref([]) // 每笔的点列
const drawing = ref(false)
const cur = ref([])
const bottomFailed = ref(false)
const kbdPen = ref({ x: Math.floor(CANVAS / 2), y: Math.floor(CANVAS / 2) })
const kbdDown = ref(false)
const STEP = 16

let ctx = null

function clamp(v) { return Math.max(0, Math.min(CANVAS - 1, v)) }

function setup() {
  const el = canvas.value
  if (!el) return
  // backing store 恒为 CANVAS(512)：与 pos() 的换算目标、draw.mjs 的判定空间同一个坐标系。
  // 之前 backing 跟着 clientWidth 走、repaint 却直接画 512 坐标——墨迹被放大 512/宽 倍，
  // 鼠标/手指画在哪，显示就偏到哪（实抓：画的和显示的有偏差）。
  // CSS 负责显示尺寸（width:100%/max-width:360 + aspect-ratio），512 对 360 还有富余清晰度。
  el.width = CANVAS
  el.height = CANVAS
  ctx = el.getContext('2d')
  repaint()
}

function repaint() {
  if (!ctx) return
  ctx.clearRect(0, 0, CANVAS, CANVAS)
  // 底纹：临摹原色照描；描红淡影；自由画无
  const img = bottomImage.value
  if (img && props.level !== 'free') {
    ctx.globalAlpha = props.level === 'trace' ? 0.55 : 0.16
    ctx.drawImage(img, 0, 0, CANVAS, CANVAS)
    ctx.globalAlpha = 1
  }
  // 玩家笔画：朱砂粗线
  ctx.strokeStyle = '#c8442e'
  ctx.lineWidth = Math.max(6, CANVAS / 64)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const pts of [...strokes.value, cur.value]) {
    if (!pts.length) continue // mount 期 cur 是空数组：跳过，别让它进单点分支崩掉（实抓）
    if (pts.length === 1) {
      ctx.beginPath()
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2)
      ctx.fillStyle = '#c8442e'
      ctx.fill()
      continue
    }
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  // 键盘笔尖定位点：只在画布聚焦时出现，让 Tab 用户知道往哪画
  if (typeof document !== 'undefined' && document.activeElement === canvas.value) {
    ctx.save()
    ctx.strokeStyle = '#2b6cb0'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(kbdPen.value.x, kbdPen.value.y, 8, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
}

const bottomImage = ref(null)
function loadBottom() {
  if (!props.glyphUrl) { repaint(); return }
  const img = new Image()
  img.onload = () => { bottomFailed.value = false; bottomImage.value = img; repaint() }
  // P2-08：底纹图加载失败必须冒泡给父组件显示提示，不能静默留个空白板
  img.onerror = () => { bottomFailed.value = true; emit('glyph-error') }
  img.src = props.glyphUrl
}
onMounted(() => {
  setup()
  loadBottom()
})
watch(() => [props.level, props.glyphUrl], () => {
  strokes.value = []
  cur.value = []
  bottomImage.value = null
  bottomFailed.value = false
  kbdDown.value = false
  kbdPen.value = { x: Math.floor(CANVAS / 2), y: Math.floor(CANVAS / 2) }
  loadBottom()
  repaint()
})

function pos(e) {
  const el = canvas.value
  const rect = el.getBoundingClientRect()
  return {
    x: ((e.clientX - rect.left) / rect.width) * 512,
    y: ((e.clientY - rect.top) / rect.height) * 512,
  }
}

function down(e) {
  if (props.disabled) return
  e.preventDefault()
  // 捕获指针：手指/鼠标划出画布后 move/up 仍送回本元素，一笔不会在边缘断掉。
  // 冒烟测试用合成 PointerEvent（无活动指针），setPointerCapture 会抛 NotFoundError，需兜住。
  try { e.currentTarget?.setPointerCapture?.(e.pointerId) } catch { /* 合成事件无捕获，忽略 */ }
  drawing.value = true
  cur.value = [pos(e)]
  repaint()
}
function move(e) {
  if (!drawing.value) return
  e.preventDefault()
  cur.value.push(pos(e))
  repaint()
}
function finishStroke() {
  if (cur.value.length) strokes.value = [...strokes.value, cur.value].slice(-10)
  cur.value = []
  emit('change', strokes.value.length)
  repaint()
}
function up() {
  if (!drawing.value) return
  drawing.value = false
  finishStroke()
}

// 键盘替代：Tab 聚焦画布 → 方向键移动笔尖，空格/回车落笔与收笔。
function onKey(e) {
  if (props.disabled) return
  const dirs = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  }
  const d = dirs[e.key]
  if (d) {
    e.preventDefault()
    const x = clamp(kbdPen.value.x + d[0] * STEP)
    const y = clamp(kbdPen.value.y + d[1] * STEP)
    kbdPen.value = { x, y }
    if (kbdDown.value) { cur.value.push({ x, y }); repaint() }
    return
  }
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    if (kbdDown.value) { kbdDown.value = false; finishStroke() }
    else { kbdDown.value = true; cur.value = [{ ...kbdPen.value }]; repaint() }
  }
}

function undo() {
  strokes.value = strokes.value.slice(0, -1)
  emit('change', strokes.value.length)
  repaint()
}
function clearAll() {
  strokes.value = []
  emit('change', 0)
  repaint()
}
function submit() {
  emit('submit', strokes.value.map((s) => s.slice()))
}
</script>

<template>
  <div class="board-wrap">
    <canvas
      ref="canvas"
      class="draw"
      tabindex="0"
      role="application"
      aria-label="甲骨画布：方向键移动笔尖，空格或回车落笔、再按一次收笔；也可用鼠标或手指直接画"
      touch-action="none"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @lostpointercapture="up"
      @keydown="onKey"
      @focus="repaint"
      @blur="repaint"
    ></canvas>
    <div class="tools">
      <button class="tbtn" :disabled="disabled || !strokes.length" @click="undo">撤销</button>
      <button class="tbtn" :disabled="disabled || !strokes.length" @click="clearAll">清空</button>
      <button class="tbtn go" :disabled="disabled || !strokes.length" @click="submit">画好了</button>
    </div>
  </div>
</template>

<style scoped>
.board-wrap { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.draw {
  width: 100%;
  max-width: 360px;
  aspect-ratio: 1;
  border: 1.5px dashed var(--line);
  border-radius: var(--radius);
  background: var(--paper-2);
  touch-action: none;
  cursor: crosshair;
}
.draw:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
.tools { display: flex; gap: 10px; }
.tbtn {
  display:inline-flex; align-items:center; justify-content:center; min-height:var(--dc-tap-h); padding:0 20px; border: 1px solid var(--line); border-radius:999px;
  background: var(--surface-hi); color: var(--ink);
  font-size: 15px; cursor: pointer; font-family: var(--round);
}
.tbtn:hover:not(:disabled) { border-color: var(--c-primary); color: var(--c-primary); }
.tbtn:disabled { opacity: .5; cursor: default; }
.tbtn.go { background: var(--c-primary); border-color: var(--c-primary); color: var(--paper); }
.tbtn.go:hover:not(:disabled) { color: var(--paper); filter: brightness(1.06); }
</style>
