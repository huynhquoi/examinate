import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError } from '@/features/practice/practice-api'
import type { PracticeAttemptRow, PracticeExamCard, PracticeTag } from '@/features/practice/practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

export type HomeStats = {
  examsDone: number
  attemptsDone: number
  bestFullScore: number | null
  dictationGroupsDone: number
  // Optional: an older student-home deploy omits it, which only hides the review tile.
  vocabDue?: number
}

export type HomeShelf = {
  tag: PracticeTag | null
  total: number
  exams: PracticeExamCard[]
}

export type HomeLatestAttempt = Omit<PracticeAttemptRow, 'duration_seconds'> & { exam_hidden: boolean }

export type StudentHome = {
  studentName: string
  stats: HomeStats
  latestAttempt: HomeLatestAttempt | null
  shelves: HomeShelf[]
}

export async function fetchStudentHome(identityToken: string, signal?: AbortSignal): Promise<StudentHome> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${withFunctionRegion('student-home')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken }),
    signal,
  })

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (!res.ok) throw new Error(`student-home lỗi ${res.status}`)

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (
    typeof body?.studentName !== 'string' ||
    typeof body?.stats !== 'object' ||
    body.stats === null ||
    typeof body?.latestAttempt !== 'object' ||
    !Array.isArray(body?.shelves)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu trang chủ.')
  }
  return body as unknown as StudentHome
}
