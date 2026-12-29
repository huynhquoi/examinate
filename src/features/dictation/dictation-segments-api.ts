import { callFunction } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationSegmentsPage } from './dictation-types'

export type DictationSegmentsInput = {
  part: number | null
  unattemptedOnly: boolean
  page: number
}

export async function dictationSegments(
  input: DictationSegmentsInput,
  signal?: AbortSignal,
): Promise<DictationSegmentsPage> {
  const res = await callFunction('dictation-segments', {
    part: input.part,
    unattemptedOnly: input.unattemptedOnly,
    page: input.page,
  }, signal)

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (res.status === 400) throw new PracticeRejectedError('Bộ lọc không hợp lệ.')
  if (!res.ok) throw new Error(`dictation-segments lỗi ${res.status}`)

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (
    !Array.isArray(body?.segments) ||
    typeof body?.page !== 'number' ||
    typeof body?.pageSize !== 'number' ||
    typeof body?.total !== 'number'
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách đoạn nghe.')
  }
  return body as unknown as DictationSegmentsPage
}
