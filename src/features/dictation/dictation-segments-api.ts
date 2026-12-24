import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { withFunctionRegion } from '@/lib/edge-function-region'
import type { DictationSegmentsPage } from './dictation-types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

export type DictationSegmentsInput = {
  part: number | null
  unattemptedOnly: boolean
  page: number
}

export async function dictationSegments(
  identityToken: string,
  input: DictationSegmentsInput,
  signal?: AbortSignal,
): Promise<DictationSegmentsPage> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${withFunctionRegion('dictation-segments')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken,
      part: input.part,
      unattemptedOnly: input.unattemptedOnly,
      page: input.page,
    }),
    signal,
  })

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
