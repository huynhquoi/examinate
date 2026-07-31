/**
 * Token → attempt + exam + state. Bước mở đầu của MỌI function của học sinh.
 *
 * Tách ra ở phase 07 vì đã có bốn function làm đúng chuỗi này (`start-attempt`,
 * `sync-answers`, `submit-attempt`, `start-listening`, `report-stall`). Lặp năm lần
 * thì một sửa đổi về cách từ chối token sẽ sót chỗ — mà đó đúng là chỗ không được sót.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { computeAttemptState, type AttemptState, type AttemptTiming } from './attempt-state.ts'

export type AttemptRecord = {
  id: string
  exam_id: string
  status: string
  expires_at: string
  listening_started_at: string | null
  reading_started_at: string | null
  stall_credit_seconds: number
}

export type ExamRecord = {
  duration_listening: number
  duration_reading: number
  is_published: boolean
  /** Tổng độ dài băng Listening. Quyết định deadline — xem `effectiveListeningSeconds`. */
  listening_audio_seconds: number
}

export type LookupResult =
  | { ok: true; attempt: AttemptRecord; exam: ExamRecord; state: AttemptState; hasListening: boolean }
  /** Token không dùng được — caller trả `rejectToken()`, KHÔNG nói rõ vì sao. */
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'server_error' }

const ATTEMPT_COLUMNS =
  'id, exam_id, status, expires_at, listening_started_at, reading_started_at, stall_credit_seconds'

export async function lookupAttempt(
  supabase: SupabaseClient,
  token: string,
  now: Date,
): Promise<LookupResult> {
  const { data: attempt, error } = await supabase
    .from('exam_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('token', token)
    .maybeSingle()

  if (error) return { ok: false, reason: 'server_error' }
  if (!attempt) return { ok: false, reason: 'invalid' }

  const { data: exam, error: examError } = await supabase
    .from('exams')
    .select('duration_listening, duration_reading, is_published')
    .eq('id', attempt.exam_id)
    .single()

  if (examError) return { ok: false, reason: 'server_error' }
  // Đề đã bị rút (`is_published = false`) → token thành vô dụng, không phân biệt
  // với token sai.
  if (!exam || !exam.is_published) return { ok: false, reason: 'invalid' }

  // Tổng độ dài băng quyết định deadline Listening (§6 — phần Nghe hết khi băng hết,
  // xem `effectiveListeningSeconds`), nên phải đọc `audio_duration_seconds`, không chỉ
  // đếm số group.
  //
  // Audio là MỘT FILE MỖI GROUP từ migration `20260731160000` — trước đây đọc từ bảng
  // audio-theo-part.
  const { data: audio, error: audioError } = await supabase
    .from('question_groups')
    .select('audio_duration_seconds')
    .eq('exam_id', attempt.exam_id)
    .not('audio_url', 'is', null)

  // FAIL-CLOSED. Query này quyết định học sinh vào Listening hay vào thẳng Reading,
  // và quyết định đó bị đóng dấu VĨNH VIỄN. Nuốt lỗi ở đây = một blip mạng xoá sạch
  // 45 phút Listening của một học sinh, không có đường hồi phục.
  if (audioError) return { ok: false, reason: 'server_error' }

  const segments = audio ?? []
  const examRecord = {
    ...(exam as Omit<ExamRecord, 'listening_audio_seconds'>),
    listening_audio_seconds: segments.reduce(
      (sum, g) => sum + (g.audio_duration_seconds ?? 0),
      0,
    ),
  } as ExamRecord

  return {
    ok: true,
    attempt: attempt as AttemptRecord,
    exam: examRecord,
    state: computeAttemptState(attempt as AttemptTiming, examRecord, now),
    hasListening: segments.length > 0,
  }
}

/** Đọc lại attempt sau khi UPDATE rồi tính lại state. */
export async function recomputeState(
  supabase: SupabaseClient,
  attemptId: string,
  exam: ExamRecord,
  now: Date,
): Promise<{ attempt: AttemptRecord; state: AttemptState } | null> {
  const { data } = await supabase
    .from('exam_attempts')
    .select(ATTEMPT_COLUMNS)
    .eq('id', attemptId)
    .single()

  if (!data) return null
  return {
    attempt: data as AttemptRecord,
    state: computeAttemptState(data as AttemptTiming, exam, now),
  }
}
