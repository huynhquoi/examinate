/**
 * Mở xem lại + thống kê câu sai. Phase 09.
 *
 * Bảng điểm KHÔNG cần hook riêng: điểm là cột trên `exam_attempts`, `useAttempts`
 * (phase 08) đã trả về đủ. Một query thứ hai cho cùng dữ liệu là hai nguồn sự thật.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'

export type QuestionStat = {
  question_no: number
  part: number
  /** Số HS đã nộp CÓ chọn đáp án cho câu này. */
  answered: number
  /** Số HS đã nộp KHÔNG được điểm câu này (sai, bỏ trống, hoặc bị clamp). */
  wrong: number
  /** Tổng số lượt ĐÃ NỘP của đề. Không tính lượt đang thi. */
  graded_total: number
}

/**
 * Thống kê câu sai nhiều nhất.
 *
 * Đi qua RPC `exam_question_stats` vì `questions` và `attempt_answers` deny-all với
 * `authenticated` (NEVER #2). Hàm đó SECURITY DEFINER và tự kiểm quyền sở hữu đề.
 *
 * `enabled` theo `hasSubmitted`: gọi khi chưa ai nộp thì trả về danh sách toàn số 0,
 * và một bảng toàn số 0 trông như hệ thống hỏng.
 */
export function useQuestionStats(examId: string | null, hasSubmitted: boolean) {
  return useQuery({
    queryKey: ['teacher', 'question-stats', examId ?? ''],
    enabled: examId !== null && hasSubmitted,
    queryFn: async (): Promise<QuestionStat[]> => {
      const { data, error } = await supabase.rpc('exam_question_stats', { p_exam_id: examId })
      if (error) {
        // Hàm raise ASCII (PostgREST không serialize được tiếng Việt trong `raise` —
        // HANDOFF §2). Dịch lại ở đây.
        if (error.message.includes('not yours')) {
          throw new Error('Đề này không phải của bạn.')
        }
        throw new Error(error.message)
      }
      return (data ?? []) as QuestionStat[]
    },
  })
}

/**
 * Mở xem lại cho nhiều lượt cùng lúc.
 *
 * CHỈ mở cho lượt ĐÃ NỘP. Mở cho lượt đang thi là vô nghĩa (`get-result` trả 403 khi
 * chưa nộp) nhưng tệ hơn thế: em ấy nộp xong là có đáp án ngay, trong lúc lớp còn
 * đang thi — đúng cái §8 tồn tại để chặn.
 *
 * Không có "mở tất cả mọi đề": mutation này luôn gắn với MỘT `examId`.
 */
export function useUnlockReview(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (attemptIds: string[]): Promise<number> => {
      if (examId === null || attemptIds.length === 0) return 0

      const { data, error } = await supabase
        .from('exam_attempts')
        .update({ review_unlocked_at: new Date().toISOString() })
        .in('id', attemptIds)
        .eq('exam_id', examId) // RLS đã lọc theo đề của GV; đây là lớp thứ hai
        .eq('status', 'submitted')
        .select('id')

      if (error) throw new Error(error.message)
      return (data ?? []).length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'attempts', examId ?? ''] }),
  })
}

/** Đóng lại — dùng khi mở nhầm lúc lớp còn đang thi. */
export function useLockReview(examId: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (attemptIds: string[]): Promise<number> => {
      if (examId === null || attemptIds.length === 0) return 0
      const { data, error } = await supabase
        .from('exam_attempts')
        .update({ review_unlocked_at: null })
        .in('id', attemptIds)
        .eq('exam_id', examId)
        .select('id')
      if (error) throw new Error(error.message)
      return (data ?? []).length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'attempts', examId ?? ''] }),
  })
}
