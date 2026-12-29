import { callFunction, IdentityExpiredError, readJson, SessionUnavailableError } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import type { PracticeHub, PracticeResult, PracticeSession } from './practice-types'

export class PracticeRejectedError extends Error {}

export { IdentityExpiredError }

export const submitErrorMessage = (err: unknown, fallback: string): string =>
  err instanceof PracticeRejectedError || err instanceof SessionUnavailableError ? err.message : fallback

export type PracticeHubInput = {
  page?: number
  tagId?: string | null
  q?: string
  listeningOnly?: boolean
}

export async function practiceHub(
  input?: PracticeHubInput,
  signal?: AbortSignal,
): Promise<PracticeHub> {
  const res = await callFunction('practice-hub', {
    page: input?.page ?? 1,
    tagId: input?.tagId ?? null,
    q: input?.q ?? '',
    listeningOnly: input?.listeningOnly ?? false,
  }, signal)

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

export async function practiceStart(input: PracticeStartInput,
): Promise<PracticeSession> {
  const res = await callFunction('practice-start', {
    examId: input.examId,
    scope: input.scope,
    parts: input.parts ?? null,
    selfTimerSeconds: input.selfTimerSeconds ?? null,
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
  practiceAttemptId: string,
  answers: Record<string, string>,
  durationSeconds: number,
): Promise<PracticeResult> {
  const res = await callFunction('practice-submit', { practiceAttemptId, answers, durationSeconds })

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
