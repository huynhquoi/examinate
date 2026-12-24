import { MalformedPayloadError } from '@/features/exam/exam-errors'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import { IdentityExpiredError, PracticeRejectedError } from './practice-api'
import type { PracticeExamCard } from './practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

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

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function fetchExam(
  identityToken: string,
  action: 'detail' | 'answers' | 'wrong',
  examId: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-exam')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action, examId }),
  })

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

export async function practiceExamDetail(
  identityToken: string,
  examId: string,
): Promise<PracticeExamDetailData> {
  const body = await fetchExam(identityToken, 'detail', examId)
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

export async function practiceExamAnswers(
  identityToken: string,
  examId: string,
): Promise<PracticeExamAnswers> {
  const body = await fetchExam(identityToken, 'answers', examId)
  if (!Array.isArray(body.groups) || !Array.isArray(body.questions)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng đáp án.')
  }
  return body as unknown as PracticeExamAnswers
}

export async function practiceExamWrong(
  identityToken: string,
  examId: string,
): Promise<PracticeExamAnswers> {
  const body = await fetchExam(identityToken, 'wrong', examId)
  if (!Array.isArray(body.groups) || !Array.isArray(body.questions)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách câu sai.')
  }
  return body as unknown as PracticeExamAnswers
}
