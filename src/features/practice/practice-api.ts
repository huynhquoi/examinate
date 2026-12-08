import { MalformedPayloadError } from '@/features/exam/exam-errors'
import type { PracticeHub, PracticeResult, PracticeSession } from './practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

export class PracticeRejectedError extends Error {}

export class IdentityExpiredError extends Error {}

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

export async function practiceJoin(
  name: string,
): Promise<{ identityToken: string; studentName: string }> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-join')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không vào được. Kiểm tra lại họ tên rồi thử lần nữa.',
    )
  }
  if (!res.ok) throw new Error(`practice-join lỗi ${res.status}`)

  const body = await readJson(res)
  if (typeof body?.identityToken !== 'string' || typeof body?.studentName !== 'string') {
    throw new MalformedPayloadError('Máy chủ không trả về mã định danh.')
  }
  return { identityToken: body.identityToken, studentName: body.studentName }
}

export type PracticeHubInput = {
  page?: number
  tagId?: string | null
  q?: string
  listeningOnly?: boolean
}

export async function practiceHub(
  identityToken: string,
  input?: PracticeHubInput,
  signal?: AbortSignal,
): Promise<PracticeHub> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-hub')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken,
      page: input?.page ?? 1,
      tagId: input?.tagId ?? null,
      q: input?.q ?? '',
      listeningOnly: input?.listeningOnly ?? false,
    }),
    signal,
  })

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (!res.ok) throw new Error(`practice-hub lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    typeof body?.studentName !== 'string' ||
    !Array.isArray(body?.tags) ||
    !Array.isArray(body?.exams) ||
    typeof body?.page !== 'number' ||
    typeof body?.pageSize !== 'number' ||
    typeof body?.total !== 'number'
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách đề.')
  }
  return body as unknown as PracticeHub
}

export type PracticeStartInput = {
  examId: string
  scope: 'full' | 'part'
  parts?: number[]
  selfTimerSeconds?: number
}

export async function practiceStart(
  identityToken: string,
  input: PracticeStartInput,
): Promise<PracticeSession> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-start')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken,
      examId: input.examId,
      scope: input.scope,
      parts: input.parts ?? null,
      selfTimerSeconds: input.selfTimerSeconds ?? null,
    }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không bắt đầu được lượt luyện tập này.',
    )
  }
  if (!res.ok) throw new Error(`practice-start lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    typeof body?.practiceAttemptId !== 'string' ||
    !Array.isArray(body?.groups) ||
    !Array.isArray(body?.questions) ||
    !Number.isFinite(body?.elapsedSeconds)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng đề luyện tập.')
  }
  return body as unknown as PracticeSession
}

export async function practiceSubmit(
  identityToken: string,
  practiceAttemptId: string,
  answers: Record<string, string>,
  durationSeconds: number,
): Promise<PracticeResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-submit')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, practiceAttemptId, answers, durationSeconds }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không nộp được lượt luyện tập này.',
    )
  }
  if (!res.ok) throw new Error(`practice-submit lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    body === null ||
    typeof body.score !== 'object' ||
    body.score === null ||
    !Array.isArray(body.questions) ||
    !Array.isArray(body.groups)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả kết quả sau khi nộp bài.')
  }
  return body as unknown as PracticeResult
}
