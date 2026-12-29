import { callFunction, readJson } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationAttemptDetail, DictationHistoryList } from './dictation-types'

async function callHistory(
  action: 'list' | 'detail',
  extra: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await callFunction('dictation-history', { action, ...extra })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : action === 'list'
          ? 'Không tải được lịch sử luyện nghe.'
          : 'Không xem được lượt này.',
    )
  }
  if (!res.ok) throw new Error(`dictation-history lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

export async function dictationHistoryList(
  page: number,
  examId?: string,
): Promise<DictationHistoryList> {
  const body = await callHistory('list', examId ? { page, examId } : { page })
  if (!Array.isArray(body.attempts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách lịch sử.')
  }
  return body as unknown as DictationHistoryList
}

export async function dictationHistoryDetail(attemptId: string,
): Promise<DictationAttemptDetail> {
  const body = await callHistory('detail', { attemptId })
  if (!Array.isArray(body.answers) || !Array.isArray(body.correct)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu xem lại.')
  }
  return body as unknown as DictationAttemptDetail
}
