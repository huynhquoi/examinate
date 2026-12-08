import { READING_PARTS } from '../../lib/toeic-constants'

const READING = new Set<number>(READING_PARTS)

export const TIMER_PRESET_SECONDS = [900, 1800, 2700, 3600] as const

export type PracticeStepParams = {
  parts: number[] | null
  timer: number | null
}

export type ParsePracticeStepParamsResult = { ok: true; value: PracticeStepParams } | { ok: false }

function parseParts(raw: string | null, examParts: number[]): number[] | null | 'invalid' {
  if (raw === null) return null

  const seen = new Set<number>()
  for (const token of raw.split(',')) {
    const n = Number(token)
    if (!Number.isInteger(n) || n < 1 || n > 7) return 'invalid'
    if (seen.has(n)) return 'invalid'
    seen.add(n)
  }

  const parts = [...seen].sort((a, b) => a - b)
  if (!parts.every((p) => examParts.includes(p))) return 'invalid'
  return parts
}

function parseTimer(raw: string | null): number | null | 'invalid' {
  if (raw === null) return null
  const n = Number(raw)
  if (!(TIMER_PRESET_SECONDS as readonly number[]).includes(n)) return 'invalid'
  return n
}

export function parsePracticeStepParams(
  search: URLSearchParams,
  examParts: number[],
): ParsePracticeStepParamsResult {
  const parts = parseParts(search.get('parts'), examParts)
  if (parts === 'invalid') return { ok: false }

  const timer = parseTimer(search.get('timer'))
  if (timer === 'invalid') return { ok: false }

  if (timer !== null && (parts === null || !parts.some((p) => READING.has(p)))) {
    return { ok: false }
  }

  return { ok: true, value: { parts, timer } }
}

export function buildPracticeDoSearch(parts: number[] | null, timerSeconds: number | null): string {
  if (parts === null) return ''
  const params = new URLSearchParams()
  params.set('parts', parts.join(','))
  if (timerSeconds !== null) params.set('timer', String(timerSeconds))
  return `?${params.toString()}`
}
