import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationGroup, DictationResult } from './dictation-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

export async function dictationStart(
  identityToken: string,
  examId: string,
): Promise<DictationGroup[]> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('dictation-start')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, examId }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Không mở được luyện nghe cho đề này.',
    )
  }
  if (!res.ok) throw new Error(`dictation-start lỗi ${res.status}`)

  const body = await readJson(res)
  if (!Array.isArray(body?.groups)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách đoạn luyện nghe.')
  }
  return body.groups as DictationGroup[]
}

export type DictationSubmitArgs = {
  examId: string
  groupId: string
  answers: string[]
  blankCount: number
  durationSeconds: number
}

export async function dictationSubmit(
  identityToken: string,
  args: DictationSubmitArgs,
): Promise<DictationResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('dictation-submit')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, ...args }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Nộp bài luyện nghe thất bại.',
    )
  }
  if (!res.ok) throw new Error(`dictation-submit lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null || !Array.isArray(body.answers) || !Array.isArray(body.correct)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng kết quả luyện nghe.')
  }
  return body as unknown as DictationResult
}
