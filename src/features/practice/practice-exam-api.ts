/**
 * `practice-exam` (phase 02, MỚI) — hai action `detail`/`answers` cho `/practice/:examId`,
 * cùng tiền lệ hai action của `practice-history` (xem `practice-history-api.ts`). Tách
 * khỏi `practice-api.ts` (đã 163 dòng — phase 02, Related Code Files) và khỏi
 * `practice-history-api.ts` (function Edge khác hẳn, dù cùng khuôn hai action).
 *
 * `fetch` THUẦN, KHÔNG TanStack Query — `/practice` nằm ngoài subtree `/teacher`
 * (CLAUDE.md §7).
 *
 * 403 = `IdentityExpiredError`, ĐƠN NGHĨA (token chết) — `practice-exam` luôn cần
 * `identityToken` hợp lệ để phục vụ (không có nhánh 403 nào khác như
 * `practiceStart`/`practiceSubmit`), cùng nghĩa 403 của `practiceHub` (phase 02, Key
 * Insight #8).
 *
 * 404 `exam_unavailable` = đề không tồn tại HOẶC đã ẩn (`is_disabled`) — server CỐ Ý
 * gộp hai lý do (CLAUDE.md §9: không cho dò được examId nào tồn tại). `ExamUnavailableError`
 * KHÔNG mang message của server (không có gì để hiện ngoài "đề không còn mở") — nơi gọi
 * tự quyết câu hiển thị.
 */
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

/** Đề không tồn tại hoặc đã ẩn — gộp một lỗi, không lộ cái nào trong hai (CLAUDE.md §9). */
export class ExamUnavailableError extends Error {}

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function fetchExam(
  identityToken: string,
  action: 'detail' | 'answers',
  examId: string,
): Promise<Record<string, unknown>> {
  // `action` đi trong BODY — `practice-exam/index.ts` đọc `body.action`, cùng quy ước
  // `practice-history-api.ts`. Để trên query string thì server thấy `undefined` → 400.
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
): Promise<PracticeExamCard> {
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
  return exam as unknown as PracticeExamCard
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
