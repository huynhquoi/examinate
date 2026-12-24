import { json, UUID_RE } from '../_shared/http.ts'

export type Body = Record<string, unknown>
export type ExamRef = { id: string; title: string }

export const badRequest = (message: string) => json({ error: 'bad_request', message }, 400)

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)

// Validation only; the RPC sorts and de-duplicates.
export function parseParts(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 7) return null
  return raw.every((p) => typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 7)
    ? (raw as number[])
    : null
}

const MAX_GROUP_QUESTIONS = 10

export function parseAnswers(raw: unknown): Record<string, string> | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const entries = Object.entries(raw as Record<string, unknown>)
  if (entries.length === 0 || entries.length > MAX_GROUP_QUESTIONS) return null
  return entries.every(([k, v]) => UUID_RE.test(k) && typeof v === 'string' && /^[A-D]$/.test(v))
    ? (raw as Record<string, string>)
    : null
}

// Display-only seconds measured by the client; clamped here too so a huge value cannot overflow the integer param.
export function parseElapsed(raw: unknown): number | null | 'invalid' {
  if (raw === undefined || raw === null) return null
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.min(900, Math.max(0, Math.round(raw))) : 'invalid'
}
