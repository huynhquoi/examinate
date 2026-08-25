/**
 * 4 hook thống kê luyện tập GỘP THEO ĐỀ và THEO GV — song song `use-practice-stats.ts`
 * (gộp theo HỌC SINH). Bốn RPC `security definer` mới ở Phase 01, cùng khuôn dịch lỗi
 * 42501 (`translateOwnershipError`, export từ `use-practice-stats.ts`).
 *
 * Hai hook theo-đề (`usePracticeExamSummary`, `usePracticeExamWeakQuestions`): RPC gate
 * ownership bằng RAISE 42501 khi đề không phải của GV gọi.
 * Hai hook toàn-hệ-thống (`usePracticeDashboardOverview`, `usePracticeTopWrongQuestions`):
 * không nhận `examId` nên không có gì để raise — RPC tự lọc theo `auth.uid()`, GV khác
 * nhận 0 hàng, không phải lỗi (xem migration `20260820230000_practice_dashboard_stats.sql`).
 *
 * `enabled` của 2 hook theo-đề chỉ cần `examId !== null` — KHÔNG thêm điều kiện "đã có
 * lượt luyện" như `useQuestionStats`: `practice_exam_summary` trả số 0 có nghĩa thật
 * ("chưa ai luyện đề này"), không phải một bảng toàn 0 trông như hệ thống hỏng.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { translateOwnershipError, type PracticeWeakQuestion } from './use-practice-stats'

const EXAM_NOT_YOURS = 'Đề này không phải của bạn.'

export type PracticeExamSummary = {
  total_attempts: number
  submitted_attempts: number
  distinct_students: number
  full_attempts: number
  /** Chỉ lượt `scope='full'` đã nộp. `null` nếu chưa có lượt full nào. */
  avg_total_score: number | null
  /** `sum(raw_correct)/sum(raw_total)` CÓ TRỌNG SỐ, mọi lượt đã nộp. `null` nếu chưa ai nộp. */
  avg_raw_percent: number | null
}

export type PracticeOverviewRow = {
  exam_id: string
  exam_title: string
  practice_enabled: boolean
  total_attempts: number
  submitted_attempts: number
  distinct_students: number
  avg_total_score: number | null
}

export type PracticeTopWrongRow = {
  exam_id: string
  exam_title: string
  question_no: number
  part: number
  times_answered: number
  times_wrong: number
}

/** Thống kê tổng của MỘT đề. `examId` null → không gọi. */
export function usePracticeExamSummary(examId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-exam-summary', examId ?? ''],
    enabled: examId !== null,
    queryFn: async (): Promise<PracticeExamSummary> => {
      const { data, error } = await supabase.rpc('practice_exam_summary', { p_exam_id: examId })
      if (error) throw new Error(translateOwnershipError(error, EXAM_NOT_YOURS))
      const row = (data ?? [])[0] as PracticeExamSummary | undefined
      if (!row) throw new Error('Không nhận được thống kê từ server.')
      return row
    },
  })
}

/** Câu hay sai nhất của MỘT đề, gộp mọi học sinh. Cùng hình dạng `PracticeWeakQuestion`. */
export function usePracticeExamWeakQuestions(examId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-exam-weak-questions', examId ?? ''],
    enabled: examId !== null,
    queryFn: async (): Promise<PracticeWeakQuestion[]> => {
      const { data, error } = await supabase.rpc('practice_exam_weak_questions', {
        p_exam_id: examId,
      })
      if (error) throw new Error(translateOwnershipError(error, EXAM_NOT_YOURS))
      return (data ?? []) as PracticeWeakQuestion[]
    },
  })
}

/** Mọi đề của GV kèm thống kê luyện tập. Đề chưa ai luyện vẫn hiện, số 0. */
export function usePracticeDashboardOverview() {
  return useQuery({
    queryKey: ['teacher', 'practice-dashboard-overview'],
    queryFn: async (): Promise<PracticeOverviewRow[]> => {
      const { data, error } = await supabase.rpc('practice_dashboard_overview')
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeOverviewRow[]
    },
  })
}

/** Câu hay sai nhất XUYÊN mọi đề của GV, mặc định 10 dòng. */
export function usePracticeTopWrongQuestions(limit = 10) {
  return useQuery({
    queryKey: ['teacher', 'practice-top-wrong-questions', String(limit)],
    queryFn: async (): Promise<PracticeTopWrongRow[]> => {
      const { data, error } = await supabase.rpc('practice_top_wrong_questions', {
        p_limit: limit,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeTopWrongRow[]
    },
  })
}
