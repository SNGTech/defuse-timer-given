<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { loadState, saveState } from './storage'

const RESET_CODE = '1337'

// ---- state (persisted per browser in localStorage) ----
const form = reactive({ m: '10', s: '0', cd: '2' })
const st = reactive({
  running: false, endAt: 0, remaining: 0, finished: false,
  coolStart: 0, coolUntil: 0, coolLen: 0
})
const now = ref(Date.now())
const status = ref('idle')

// ---- ui refs ----
const stage = ref(null)
const scale = ref(1)
const gateOpen = ref(false)
const code = ref('')
const err = ref('')
const codeInput = ref(null)

let tick = null
let coolRaf = null
let audio = null

// ---- helpers ----
const int = (v) => parseInt(String(v), 10) || 0
function cfg() {
  const mm = Math.max(0, int(form.m))
  const ss = Math.min(59, Math.max(0, int(form.s)))
  return (mm * 60 + ss) * 1000
}
function coolMs() {
  let v = parseFloat(String(form.cd))
  if (isNaN(v)) v = 2
  return Math.min(60, Math.max(0, v)) * 1000
}
function fmt(ms) {
  const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), mi = Math.floor((t % 3600) / 60), se = t % 60
  const p = (n) => String(n).padStart(2, '0')
  return (h ? h + ':' + p(mi) : p(mi)) + ':' + p(se)
}

// ---- derived ----
const displayMs = computed(() => (st.running ? Math.max(0, st.endAt - now.value) : st.remaining))
const clockText = computed(() => (st.finished ? '00:00' : fmt(displayMs.value)))
const plusDisabled = computed(() => now.value < st.coolUntil || st.finished)
const fillScale = computed(() => {
  const left = st.coolUntil - now.value
  return left > 0 && st.coolLen > 0 ? left / st.coolLen : 0
})

watch([displayMs, () => st.running], ([ms, running]) => {
  document.title = (running ? fmt(ms) + ' · ' : '') + 'timer.sh'
}, { immediate: true })

// ---- timer loop ----
function onTick() {
  now.value = Date.now()
  if (st.running && st.endAt <= now.value) finish()
}
function startTicker() { stopTicker(); tick = setInterval(onTick, 100); onTick() }
function stopTicker() { clearInterval(tick); tick = null }

function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext
    audio = audio || new C()
    if (audio.state === 'suspended') audio.resume()
    ;[0, 0.25, 0.5].forEach((d) => {
      const o = audio.createOscillator(), g = audio.createGain()
      o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.05
      o.connect(g); g.connect(audio.destination)
      o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.15)
    })
  } catch { /* no audio */ }
}

function finish() {
  st.running = false; st.finished = true; st.remaining = 0
  stopTicker()
  status.value = 'time elapsed'
  beep()
}

function start() {
  if (st.finished) return
  if (!st.running && st.remaining <= 0) {
    st.remaining = cfg()
    if (st.remaining <= 0) { status.value = 'set a duration first'; return }
  }
  st.endAt = Date.now() + st.remaining
  st.running = true
  status.value = 'running'
  startTicker()
}

function reset() {
  st.running = false; st.finished = false
  stopTicker()
  st.remaining = cfg()
  status.value = 'idle'
  now.value = Date.now()
}

// ---- +10s with cooldown ----
function runCool() {
  cancelAnimationFrame(coolRaf)
  const step = () => {
    now.value = Date.now()
    if (now.value < st.coolUntil) coolRaf = requestAnimationFrame(step)
  }
  step()
}
function addTen() {
  if (plusDisabled.value) return
  if (st.running) st.endAt += 10000
  else st.remaining = (st.remaining > 0 ? st.remaining : cfg()) + 10000
  st.coolLen = coolMs(); st.coolStart = Date.now(); st.coolUntil = st.coolStart + st.coolLen
  if (st.coolLen > 0) runCool(); else now.value = Date.now()
  if (!st.running && !st.finished) status.value = '+10s added'
}

// ---- inputs ----
function applyDuration() {
  const ms = cfg()
  if (ms <= 0) return
  if (st.finished) { st.finished = false; status.value = 'idle' }
  if (st.running) st.endAt = Date.now() + ms
  else st.remaining = ms
  now.value = Date.now()
}
function onCooldownInput() {
  if (Date.now() >= st.coolUntil) return
  st.coolLen = coolMs(); st.coolUntil = st.coolStart + st.coolLen
  runCool()
}

// ---- reset gate ----
function onResetClick() {
  if (!st.running) { reset(); return }
  gateOpen.value = true; code.value = ''; err.value = ''
  nextTick(() => codeInput.value?.focus())
}
function closeGate() { gateOpen.value = false; code.value = ''; err.value = '' }
function onCodeKey(e) {
  if (e.key === 'Escape') closeGate()
  else if (e.key === 'Enter') {
    if (code.value === RESET_CODE) { closeGate(); reset() }
    else { err.value = 'access denied'; code.value = '' }
  }
}

// ---- global keys / layout ----
function onKey(e) {
  if (e.target.tagName === 'INPUT') return
  if (e.code === 'Space') { e.preventDefault(); if (!st.running) start() }
}
function fit() { scale.value = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) }

// ---- persistence ----
function snapshot() { return { ...form, ...st } }
function persist() { saveState(snapshot()) }

function restore() {
  const d = loadState()
  st.remaining = cfg()
  if (!d) return
  form.m = d.m; form.s = d.s; form.cd = d.cd
  st.remaining = d.remaining; st.endAt = d.endAt; st.finished = d.finished
  st.coolStart = d.coolStart; st.coolUntil = d.coolUntil; st.coolLen = d.coolLen
  if (d.running) { st.running = true; status.value = 'running'; startTicker() }
  else if (st.finished) status.value = 'time elapsed'
  else if (st.remaining <= 0) st.remaining = cfg()
  if (Date.now() < st.coolUntil) runCool()
}
restore()

watch([form, st], persist, { deep: true })

onMounted(() => {
  fit()
  window.addEventListener('resize', fit)
  document.addEventListener('keydown', onKey)
  window.addEventListener('pagehide', persist)
})
onBeforeUnmount(() => {
  stopTicker(); cancelAnimationFrame(coolRaf)
  window.removeEventListener('resize', fit)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('pagehide', persist)
})
</script>

<template>
  <div id="stage" ref="stage" :style="{ transform: `translate(-50%,-50%) scale(${scale})` }">
    <p class="prompt"><b>root@room</b>:~$ timer --run<span class="cursor"></span></p>

    <div class="center">
      <div id="clock" role="timer" aria-live="off" :class="{ done: st.finished }">{{ clockText }}</div>
      <p id="status">{{ status }}</p>
    </div>

    <div class="bottom">
      <div class="cfg">
        <div class="field">
          <label for="m">minutes</label>
          <input id="m" v-model="form.m" type="number" min="0" max="999" inputmode="numeric"
                 :disabled="st.running" @input="applyDuration">
        </div>
        <div class="field">
          <label for="s">seconds</label>
          <input id="s" v-model="form.s" type="number" min="0" max="59" inputmode="numeric"
                 :disabled="st.running" @input="applyDuration">
        </div>
        <div class="field">
          <label for="cd">cooldown (s)</label>
          <input id="cd" v-model="form.cd" type="number" min="0" max="60" step="0.5" inputmode="decimal"
                 :disabled="st.running" @input="onCooldownInput">
        </div>
      </div>

      <div class="btns">
        <button v-show="!st.running" id="go" @click="start">start</button>
        <button id="reset" @click="onResetClick">reset</button>
        <button id="plus" :disabled="plusDisabled" @click="addTen">
          <i class="fill" :style="{ transform: `scaleX(${fillScale})` }"></i><span>+10s</span>
        </button>
      </div>
    </div>

    <div v-if="gateOpen" id="gate" @click.self="closeGate">
      <div class="box">
        <p>root@room:~$ enter reset code</p>
        <input id="code" ref="codeInput" v-model="code" type="password" autocomplete="off"
               maxlength="12" aria-label="reset code" @keydown="onCodeKey">
        <p id="err" role="alert">{{ err }}</p>
        <p class="hint">enter to confirm, esc to cancel</p>
      </div>
    </div>
  </div>
</template>
