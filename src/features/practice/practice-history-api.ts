import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from './practice-api'
import type { ExamPartStats, PracticeAttemptRow, StudySessionRow } from './practice-history-types'
import type { PracticeHistoryList, PracticeResult } from './practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function fetchHistory(
  identityToken: string,
  action: 'list' | 'detail' | 'part-stats',
  extra: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-history')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action, ...extra }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : action === 'detail'
          ? 'Không xem được lượt này.'
          : 'Không tải được lịch sử luyện tập.',
    )
  }
  if (!res.ok) throw new Error(`practice-history lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

export async function practiceHistoryList(
  identityToken: string,
  examId?: string,
): Promise<PracticeHistoryList> {
  const body = await fetchHistory(identityToken, 'list', { examId: examId ?? null })
  if (!Array.isArray(body.attempts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách lịch sử.')
  }
  // Older deployments omit studySessions; treat as none.
  const studySessions = Array.isArray(body.studySessions) ? (body.studySessions as StudySessionRow[]) : []
  return { attempts: body.attempts as PracticeAttemptRow[], studySessions }
}

export async function practiceHistoryDetail(
  identityToken: string,
  practiceAttemptId: string,
): Promise<PracticeResult> {
  const body = await fetchHistory(identityToken, 'detail', { practiceAttemptId })
  if (
    typeof body.score !== 'object' ||
    body.score === null ||
    !Array.isArray(body.questions) ||
    !Array.isArray(body.groups)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu xem lại.')
  }
  return body as unknown as PracticeResult
}

export async function practiceHistoryPartStats(
  identityToken: string,
  examId: string,
): Promise<ExamPartStats> {
  const body = await fetchHistory(identityToken, 'part-stats', { examId })
  if (typeof body.submittedAttempts !== 'number' || !Array.isArray(body.parts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng thống kê theo Part.')
  }
  return body as unknown as ExamPartStats
}
