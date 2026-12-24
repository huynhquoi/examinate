import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError } from '@/features/practice/practice-api'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

export type DictationExamProgress = {
  examId: string
  done: number
  total: number
  nextGroupId: string | null
}

export async function dictationExamProgress(
  identityToken: string,
  examIds: string[],
  signal?: AbortSignal,
): Promise<DictationExamProgress[]> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${withFunctionRegion('dictation-segments')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action: 'exam-progress', examIds }),
    signal,
  })

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (!res.ok) throw new Error(`dictation-segments lỗi ${res.status}`)

  const body = (await res.json().catch(() => null)) as {
    progress?: unknown
  } | null
  if (!Array.isArray(body?.progress)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng tiến độ nghe điền từ.')
  }
  return body.progress as DictationExamProgress[]
}
