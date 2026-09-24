/**
 * Lịch sử luyện tập + dictation của MỘT học sinh, phân trang SERVER-SIDE — cho
 * trang GV `student-detail.tsx` (phase 05).
 *
 * Ba RPC `security definer` mới (migration `20260928090000`), cùng gate
 * `students.created_by = auth.uid()` với `practice_weak_questions`: dịch lỗi qua
 * `translateOwnershipError` (`use-practice-stats.ts`), không tự kiểm sở hữu lại
 * phía client.
 *
 * `practice_history(uuid)` cũ (không phân trang) đã DROP — PostgREST cắt im lặng
 * ở `max_rows=1000` (row cap, `verify:row-cap`), và lịch sử một em luyện tập
 * nhiều tháng có thể vượt mốc đó. Ba hàm ở đây trả kèm `total_count` (window
 * function phía DB) để `NumericPagination` dựng số trang từ MỘT round-trip.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { translateOwnershipError } from './use-practice-stats'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

const PAGE_SIZE = 20

export type PracticedExam = {
  examId: string
  examTitle: string
}

type PracticeHistoryRpcRow = PracticeAttemptRow & { total_count: number }

/** Trang lịch sử luyện tập. `examId: null` = mọi đề (bộ lọc "Tất cả"). */
export function usePracticeHistoryPage(
  studentId: string | null,
  examId: string | null,
  page: number,
) {
  return useQuery({
    queryKey: ['teacher', 'practice-history-page', studentId ?? '', examId ?? '', page],
    enabled: studentId !== null,
    queryFn: async (): Promise<{ attempts: PracticeAttemptRow[]; total: number }> => {
      const { data, error } = await supabase.rpc('practice_history_page', {
        p_student_id: studentId,
        p_exam_id: examId,
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
      })
      if (error) throw new Error(translateOwnershipError(error))
      const rows = (data ?? []) as PracticeHistoryRpcRow[]
      return {
        // `rows` mang thêm `total_count` so với `PracticeAttemptRow` — gán thẳng
        // (không qua object literal) là hợp lệ về kiểu (structural typing không
        // kiểm dư thừa trên biến), và `PracticeHistoryTable` chỉ đọc field nó cần.
        attempts: rows,
        total: rows[0]?.total_count ?? 0,
      }
    },
  })
}

/** Đề em ấy ĐÃ luyện — bộ lọc "đề" của bảng lịch sử VÀ mặc định của bảng câu hay sai. */
export function usePracticeStudentExams(studentId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-student-exams', studentId ?? ''],
    enabled: studentId !== null,
    queryFn: async (): Promise<PracticedExam[]> => {
      const { data, error } = await supabase.rpc('practice_student_exams', {
        p_student_id: studentId,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return ((data ?? []) as { exam_id: string; exam_title: string }[]).map((r) => ({
        examId: r.exam_id,
        examTitle: r.exam_title,
      }))
    },
  })
}

/** Một hàng lịch sử luyện nghe điền từ, cho trang GV (`dictation_history_page`). */
export type TeacherDictationRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  part: number
  order_index: number
  correct_count: number
  blanks_total: number
  duration_seconds: number
  submitted_at: string
}

type DictationHistoryRpcRow = TeacherDictationRow & { total_count: number }

export function useDictationHistoryPage(studentId: string | null, page: number) {
  return useQuery({
    queryKey: ['teacher', 'dictation-history-page', studentId ?? '', page],
    enabled: studentId !== null,
    queryFn: async (): Promise<{ attempts: TeacherDictationRow[]; total: number }> => {
      const { data, error } = await supabase.rpc('dictation_history_page', {
        p_student_id: studentId,
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
      })
      if (error) throw new Error(translateOwnershipError(error))
      const rows = (data ?? []) as DictationHistoryRpcRow[]
      return {
        attempts: rows,
        total: rows[0]?.total_count ?? 0,
      }
    },
  })
}
