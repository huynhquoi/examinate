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
const MIN_PASSWORD = 8
// bcrypt ignores everything past 72 bytes.
const MAX_PASSWORD = 72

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

export function parsePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < MIN_PASSWORD || value.length > MAX_PASSWORD) {
    throw bad(`Mật khẩu phải có ${MIN_PASSWORD}–${MAX_PASSWORD} ký tự.`)
  }
  return value
}

export const parseOptionalPassword = (value: unknown) =>
  value === undefined || value === null || value === '' ? null : parsePassword(value)

export function parseLabel(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || value.trim().length > 60) throw bad(`${field} không hợp lệ.`)
  return value.trim() || null
}
