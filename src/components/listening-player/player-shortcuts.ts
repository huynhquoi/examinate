export const PLAYBACK_RATES = [0.75, 1, 1.25] as const
export type PlaybackRate = (typeof PLAYBACK_RATES)[number]

export type PlayerCommand = 'toggle' | 'back' | 'slower' | 'faster' | 'setA' | 'setB' | 'clearLoop'
export type Loop = { a: number | null; b: number | null }

export type ShortcutEventLike = {
  code: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  isComposing: boolean
  repeat: boolean
}

export const SKIP_BACK_SECONDS = 3
const MIN_LOOP_SPAN = 0.5

const KEY_TO_COMMAND: Record<string, PlayerCommand> = {
  KeyP: 'toggle',
  KeyJ: 'back',
  Comma: 'slower',
  Period: 'faster',
  KeyA: 'setA',
  KeyB: 'setB',
  KeyX: 'clearLoop',
}

export const SHORTCUT_HINT: Record<PlayerCommand, string> = {
  toggle: 'Alt+P',
  back: 'Alt+J',
  slower: 'Alt+,',
  faster: 'Alt+.',
  setA: 'Alt+A',
  setB: 'Alt+B',
  clearLoop: 'Alt+X',
}

export function matchPlayerShortcut(e: ShortcutEventLike): PlayerCommand | null {
  // Ctrl+Alt is AltGr on Windows layouts: leave it to the character it types.
  if (!e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return null
  return KEY_TO_COMMAND[e.code] ?? null
}

export function stepRate(rate: number, dir: 1 | -1): PlaybackRate {
  const i = PLAYBACK_RATES.findIndex((r) => r === rate)
  const from = i === -1 ? PLAYBACK_RATES.indexOf(1) : i
  return PLAYBACK_RATES[Math.min(PLAYBACK_RATES.length - 1, Math.max(0, from + dir))]
}

export function sanitizeRate(raw: string | null): PlaybackRate {
  const n = raw === null ? NaN : Number(raw)
  return PLAYBACK_RATES.find((r) => r === n) ?? 1
}

export function setLoopPoint(loop: Loop, point: 'a' | 'b', t: number): Loop {
  if (point === 'a') {
    const keepB = loop.b !== null && loop.b > t + MIN_LOOP_SPAN
    return { a: t, b: keepB ? loop.b : null }
  }
  if (loop.a === null || t <= loop.a + MIN_LOOP_SPAN) return loop
  return { a: loop.a, b: t }
}

export function crossedLoopEnd(prev: number, t: number, loop: Loop): boolean {
  return loop.a !== null && loop.b !== null && prev < loop.b && loop.b <= t
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
