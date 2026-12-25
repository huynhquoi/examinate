import { callFunction, readJson } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationGroup, DictationResult } from './dictation-types'

export async function dictationStart(examId: string,
): Promise<DictationGroup[]> {
  const res = await callFunction('dictation-start', { examId })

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

export async function dictationSubmit(args: DictationSubmitArgs,
): Promise<DictationResult> {
  const res = await callFunction('dictation-submit', { ...args })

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
