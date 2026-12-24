import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { IdentityExpiredError, PracticeRejectedError } from './practice-api'
import { ExamUnavailableError } from './practice-exam-api'
import type {
  StudyCheckInput,
  StudyCheckResult,
  StudyLoadError,
  StudyProgressPart,
  StudyStart,
} from './practice-study-types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function post(
  identityToken: string,
  action: 'start' | 'check' | 'progress' | 'reset',
  examId: string,
  extra: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-study')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action, examId, ...extra }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    // 403 is shared by a bad token and a hidden exam; only the error code tells them apart.
    if (res.status === 403) {
      if (body?.error === 'practice_closed') throw new ExamUnavailableError('Đề không còn mở.')
      throw new IdentityExpiredError('Không xác định được học sinh.')
    }
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Không thực hiện được. Thử lại.',
    )
  }
  if (!res.ok) throw new Error(`practice-study (${action}) lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

function parseProgress(body: Record<string, unknown>): StudyProgressPart[] {
  if (!Array.isArray(body.parts)) throw new MalformedPayloadError('Máy chủ không trả đúng tiến độ.')
  return body.parts as StudyProgressPart[]
}

export async function studyStart(identityToken: string, examId: string, parts: number[]): Promise<StudyStart> {
  const body = await post(identityToken, 'start', examId, { parts })
  if (!Array.isArray(body.groups) || !Array.isArray(body.questions) || typeof body.allDone !== 'boolean') {
    throw new MalformedPayloadError('Máy chủ không trả đúng nội dung luyện tập.')
  }
  return body as unknown as StudyStart
}

export async function studyCheck(
  identityToken: string,
  examId: string,
  input: StudyCheckInput,
): Promise<StudyCheckResult> {
  const body = await post(identityToken, 'check', examId, { ...input })
  if (!Array.isArray(body.questions) || typeof body.session !== 'object' || body.session === null) {
    throw new MalformedPayloadError('Máy chủ không trả đúng kết quả kiểm tra.')
  }
  return body as unknown as StudyCheckResult
}

export async function studyProgress(identityToken: string, examId: string): Promise<StudyProgressPart[]> {
  return parseProgress(await post(identityToken, 'progress', examId))
}

export async function studyReset(
  identityToken: string,
  examId: string,
  parts: number[],
): Promise<StudyProgressPart[]> {
  return parseProgress(await post(identityToken, 'reset', examId, { parts }))
}

export function classifyStudyError(err: unknown, fallback: string): StudyLoadError {
  if (err instanceof ExamUnavailableError) return { kind: 'closed', message: 'Đề không còn mở.' }
  if (err instanceof IdentityExpiredError) {
    return { kind: 'identity', message: 'Phiên định danh không còn hợp lệ. Vào lại bằng họ tên để tiếp tục.' }
  }
  return { kind: 'generic', message: err instanceof PracticeRejectedError ? err.message : fallback }
}
