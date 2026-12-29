import { json, UUID_RE } from '../_shared/http.ts'

export type Body = Record<string, unknown>

// Thrown by the parsers and actions; index.ts turns it into the response.
export class ActionError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
  toResponse(): Response {
    return json({ error: this.code, message: this.message }, this.status)
  }
}

const bad = (message: string) => new ActionError(400, 'bad_request', message)

const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/

export function parseId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw bad(`Thiếu ${field}.`)
  return value
}

export function parseName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (name === '' || name.length > 120) throw bad('Họ tên phải có 1–120 ký tự.')
  return name
}

export function parseEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (email.length > 254 || !EMAIL_RE.test(email)) throw bad('Email không hợp lệ.')
  return email
}

export const parseOptionalEmail = (value: unknown) =>
  value === undefined || value === null || value === '' ? null : parseEmail(value)

export function parseFlag(value: unknown, field: string): boolean {
  if (value === undefined) return false
  if (typeof value !== 'boolean') throw bad(`${field} không hợp lệ.`)
  return value
}

// Refused, not ignored: a stale page would otherwise show a password that was never set.
export function sendsPassword(body: Body): boolean {
  const rows = Array.isArray(body.rows) ? body.rows : []
  return [body, ...rows].some((o) => typeof o === 'object' && o !== null && (o as Body).password != null)
}

export function parseLabel(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || value.trim().length > 60) throw bad(`${field} không hợp lệ.`)
  return value.trim() || null
}
