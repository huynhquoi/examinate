import { callFunction, readJson } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from './practice-api'
import type { ExamPartStats, PracticeAttemptRow, StudySessionRow } from './practice-history-types'
import type { PracticeHistoryList, PracticeResult } from './practice-types'

async function fetchHistory(
  action: 'list' | 'detail' | 'part-stats',
  extra: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await callFunction('practice-history', { action, ...extra })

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

export async function practiceHistoryList(examId?: string,
): Promise<PracticeHistoryList> {
  const body = await fetchHistory('list', { examId: examId ?? null })
  if (!Array.isArray(body.attempts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách lịch sử.')
  }
  // Older deployments omit studySessions; treat as none.
  const studySessions = Array.isArray(body.studySessions) ? (body.studySessions as StudySessionRow[]) : []
  return { attempts: body.attempts as PracticeAttemptRow[], studySessions }
}

export async function practiceHistoryDetail(practiceAttemptId: string,
): Promise<PracticeResult> {
  const body = await fetchHistory('detail', { practiceAttemptId })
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

export async function practiceHistoryPartStats(examId: string,
): Promise<ExamPartStats> {
  const body = await fetchHistory('part-stats', { examId })
  if (typeof body.submittedAttempts !== 'number' || !Array.isArray(body.parts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng thống kê theo Part.')
  }
  return body as unknown as ExamPartStats
}
