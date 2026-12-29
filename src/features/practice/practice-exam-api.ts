import { callFunction, readJson } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import { IdentityExpiredError, PracticeRejectedError } from './practice-api'
import type { PracticeExamCard } from './practice-types'

export class ExamUnavailableError extends Error {}

export type ExamNeighborRef = { id: string; title: string }
export type ExamNeighbors = { prev: ExamNeighborRef | null; next: ExamNeighborRef | null }
// neighbors is optional: an older practice-exam function does not send it
export type PracticeExamDetailData = PracticeExamCard & { neighbors?: ExamNeighbors }

function parseNeighborRef(value: unknown): ExamNeighborRef | null {
  const ref = value as Record<string, unknown> | null | undefined
  return typeof ref?.id === 'string' && typeof ref.title === 'string'
    ? { id: ref.id, title: ref.title }
    : null
}

function parseNeighbors(value: unknown): ExamNeighbors | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const n = value as Record<string, unknown>
  return { prev: parseNeighborRef(n.prev), next: parseNeighborRef(n.next) }
}

async function fetchExam(
  action: 'detail' | 'answers' | 'wrong',
  examId: string,
): Promise<Record<string, unknown>> {
  const res = await callFunction('practice-exam', { action, examId })

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (res.status === 404) throw new ExamUnavailableError('Đề không còn mở.')
  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Không tải được đề.',
    )
  }
  if (!res.ok) throw new Error(`practice-exam (${action}) lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

export async function practiceExamDetail(examId: string,
): Promise<PracticeExamDetailData> {
  const body = await fetchExam('detail', examId)
  const exam = body.exam as Record<string, unknown> | undefined
  if (
    typeof exam?.id !== 'string' ||
    typeof exam?.title !== 'string' ||
    !Array.isArray(exam?.tags) ||
    !Array.isArray(exam?.parts)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng thông tin đề.')
  }
  return { ...(exam as unknown as PracticeExamCard), neighbors: parseNeighbors(body.neighbors) }
}

export type PracticeExamAnswers = {
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

export async function practiceExamAnswers(examId: string,
): Promise<PracticeExamAnswers> {
  const body = await fetchExam('answers', examId)
  if (!Array.isArray(body.groups) || !Array.isArray(body.questions)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng đáp án.')
  }
  return body as unknown as PracticeExamAnswers
}

export async function practiceExamWrong(examId: string,
): Promise<PracticeExamAnswers> {
  const body = await fetchExam('wrong', examId)
  if (!Array.isArray(body.groups) || !Array.isArray(body.questions)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách câu sai.')
  }
  return body as unknown as PracticeExamAnswers
}
