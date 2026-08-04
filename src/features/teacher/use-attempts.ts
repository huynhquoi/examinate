/**
 * Đề + lượt thi: sinh token hàng loạt và theo dõi trạng thái.
 *
 * Sinh token KHÔNG cần Edge Function: GV là `authenticated` và RLS phase 02 cho
 * ghi `exam_attempts` thuộc đề của mình. Thêm một Edge Function ở đây chỉ là một
 * lớp không làm gì.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'

export type TeacherExam = {
  id: string
  title: string
  is_published: boolean
  created_at: string
}

// `AttemptRow` sống ở `attempt-row.ts` (chỉ type, không import gì) để suite Node
// dùng được — xem ghi chú trong file đó. Re-export để caller không phải biết.
export type { AttemptRow } from './attempt-row'
import type { AttemptRow } from './attempt-row'

export function useExams() {
  return useQuery({
    queryKey: ['teacher', 'exams'],
    queryFn: async (): Promise<TeacherExam[]> => {
      const { data, error } = await supabase
        .from('exams')
        .select('id, title, is_published, created_at')
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as TeacherExam[]
    },
  })
}

const attemptsKey = (examId: string) => ['teacher', 'attempts', examId] as const

/**
 * Mở / rút đề (`is_published`).
 *
 * ─── VÌ SAO CẦN CÓ TRÊN UI ────────────────────────────────────────────────
 *
 * Đề nhập vào luôn ở `is_published = false`, và CẢ BA function của học sinh
 * (`start-attempt`, `sync-answers`, `submit-attempt`) từ chối token của đề chưa mở.
 * Không có nút này thì GV nhập đề xong, sinh link, và không cách nào cho lớp vào thi —
 * phải vào Studio sửa tay. Đã là lỗ thật: `is_published` từng chỉ được ĐỌC ở client.
 *
 * Không cần Edge Function: RLS phase 02 cho `authenticated` update `exams` của mình.
 */
export function useSetPublished() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { examId: string; published: boolean }): Promise<void> => {
      const { error } = await supabase
        .from('exams')
        .update({ is_published: input.published })
        .eq('id', input.examId)
      if (error) throw new Error(error.message)
    },
    onSuccess: async (_data, input) => {
      await qc.invalidateQueries({ queryKey: ['teacher', 'exams'] })
      // Trang theo dõi hiện cảnh báo "đề đã bị rút" — nó cũ ngay khi cờ đổi.
      await qc.invalidateQueries({ queryKey: attemptsKey(input.examId) })
    },
  })
}

/**
 * Bảng theo dõi. Tự làm mới mỗi 30s.
 *
 * Poll chứ không Realtime: 30 HS × 1 request/30s là con số vụn, và Realtime thêm
 * một kết nối websocket phải quản lý vòng đời. Đổi sang Realtime chỉ đáng khi quy
 * mô lớn hơn nhiều (bảng rủi ro phase 08).
 */
export function useAttempts(examId: string | null) {
  return useQuery({
    queryKey: attemptsKey(examId ?? ''),
    enabled: examId !== null,
    refetchInterval: 30_000,
    queryFn: async (): Promise<AttemptRow[]> => {
      const { data, error } = await supabase
        .from('exam_attempts')
        .select(
          'id, token, status, expires_at, listening_started_at, reading_started_at, ' +
            'submitted_at, raw_listening, raw_reading, total_score, ' +
            'scaled_listening, scaled_reading, review_unlocked_at, ' +
            'student:students (id, full_name, student_code, class_label)',
        )
        .eq('exam_id', examId as string)
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as AttemptRow[]
    },
  })
}

/** Preset `expires_at`. Mặc định NGẮN NHẤT — GV phải chủ động chọn dài hơn. */
export const EXPIRY_PRESETS = [
  { label: '1 giờ', hours: 1 },
  { label: '6 giờ', hours: 6 },
  { label: '1 ngày', hours: 24 },
] as const

export function useCreateAttempts(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { studentIds: string[]; hours: number }): Promise<number> => {
      if (examId === null || input.studentIds.length === 0) return 0
      const expiresAt = new Date(Date.now() + input.hours * 3600_000).toISOString()

      // MỘT insert cho cả lớp. `token` và `status` để DB tự đặt
      // (`default gen_random_uuid()` / `'pending'`) — client không sinh token, để
      // không có đường nào token bị đoán được từ phía client.
      const { error } = await supabase.from('exam_attempts').insert(
        input.studentIds.map((student_id) => ({
          exam_id: examId,
          student_id,
          expires_at: expiresAt,
        })),
      )
      if (error) throw new Error(error.message)
      return input.studentIds.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: attemptsKey(examId ?? '') }),
  })
}

const SUBMITTED_IS_FINAL =
  'Bài đã nộp — không xoá được. Điểm đã chấm và đáp án đã lưu là dữ liệu, không phải nháp.'

/**
 * Xoá một lượt thi (để sinh lại khi gặp sự cố).
 *
 * `attempt_answers` xoá theo cascade. Cố ý KHÔNG cho xoá bài ĐÃ NỘP — và rào thật
 * nằm ở trigger `protect_submitted_attempt` trong DB, không ở đây. Chỗ này chặn
 * sớm để GV thấy câu tiếng Việt ngay, và dịch lại lỗi của trigger (message trong
 * DB buộc phải ASCII — PostgREST không serialize được tiếng Việt trong `raise`).
 */
export function useDeleteAttempt(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (attempt: { id: string; status: string }) => {
      if (attempt.status === 'submitted') throw new Error(SUBMITTED_IS_FINAL)

      const { error } = await supabase.from('exam_attempts').delete().eq('id', attempt.id)
      if (error) {
        // Bài vừa được nộp xong trong lúc bảng theo dõi chưa kịp làm mới. Hình dạng
        // lỗi đã đo thật, không đoán:
        //   { code: '42501', message: 'cannot delete a submitted attempt', hint: … }
        if (error.message.includes('submitted attempt')) throw new Error(SUBMITTED_IS_FINAL)
        throw new Error(error.message)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: attemptsKey(examId ?? '') }),
  })
}
