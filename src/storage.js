// All app state lives in this browser's localStorage only.
// Nothing is sent to a server, so every device/browser keeps its own independent timer.
const KEY = 'timer.sh.v1'

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d)
const str = (v, d) => (v === undefined || v === null ? d : String(v))

export function loadState() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!d || typeof d !== 'object') return null
    return {
      m: str(d.m, '25'),
      s: str(d.s, '0'),
      cd: str(d.cd, '5'),
      running: !!d.running,
      endAt: num(d.endAt),
      remaining: num(d.remaining),
      finished: !!d.finished,
      coolStart: num(d.coolStart),
      coolUntil: num(d.coolUntil),
      coolLen: num(d.coolLen)
    }
  } catch {
    return null
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage full or blocked (e.g. private mode) — app still works in memory */
  }
}
