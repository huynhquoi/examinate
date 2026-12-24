import { callFunction } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError } from '@/features/practice/practice-api'

export type DictationExamProgress = {
  examId: string
  done: number
  total: number
  nextGroupId: string | null
}

export async function dictationExamProgress(
  examIds: string[],
  signal?: AbortSignal,
): Promise<DictationExamProgress[]> {
  const res = await callFunction('dictation-segments', { action: 'exam-progress', examIds }, signal)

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
