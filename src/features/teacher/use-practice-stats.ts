/**
 * Thống kê luyện tập của MỘT học sinh — cho trang GV `student-practice.tsx`.
 *
 * Đi qua hai RPC `security definer` (phase 01) vì "câu hay sai nhất" cần
 * `question_no`/`part` từ bảng `questions` — deny-all với `authenticated` (NEVER #2).
 * Cả hai hàm gate `students.created_by = auth.uid()` ở dòng đầu; dịch `42501` ở đây,
 * không tự kiểm lại phía client.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

// Re-export để chỗ khác đang import `PracticeAttemptRow` từ đây không vỡ — định nghĩa
// thật đã chuyển sang `practice-history-types.ts` (file thuần type, không kéo TanStack
// Query vào bundle học sinh — CLAUDE.md §7).
export type { PracticeAttemptRow }

export type PracticeWeakQuestion = {
  question_no: number
  part: number
  times_answered: number
  times_wrong: number
}

const NOT_YOURS = 'Học sinh này không phải của bạn.'

/**
 * Hàm raise ASCII thuần `'... not found or not yours'` errcode 42501 (PostgREST không
 * serialize được tiếng Việt trong `raise` — HANDOFF §2). Dịch lại ở đây, cùng khuôn
 * `useQuestionStats`.
 *
 * `notYoursMessage` cho phép RPC ở ngữ cảnh khác (đề, thay vì học sinh — xem
 * `use-practice-dashboard.ts`) dùng đúng danh từ, không lặp lại y nguyên câu
 * "Học sinh này..." sai ngữ cảnh. Export để dùng chung (DRY) thay vì copy nguyên hàm.
 */
export function translateOwnershipError(
  error: { message: string },
  notYoursMessage: string = NOT_YOURS,
): string {
  if (error.message.includes('not yours')) return notYoursMessage
  if (error.message.includes('not authenticated')) {
    return 'Phiên đăng nhập đã hết hạn, tải lại trang.'
  }
  return error.message
}

/** Mọi lượt luyện tập của một em, mới nhất trước — kể cả lượt CHƯA NỘP (bỏ dở). */
export function usePracticeHistory(studentId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-history', studentId ?? ''],
    enabled: studentId !== null,
    queryFn: async (): Promise<PracticeAttemptRow[]> => {
      const { data, error } = await supabase.rpc('practice_history', {
        p_student_id: studentId,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeAttemptRow[]
    },
  })
}

/**
 * Câu hay sai nhất của một em, trong MỘT đề cụ thể.
 *
 * ─── `examId` KHÔNG ĐƯỢC ĐỂ NULL KHI CÓ DỮ LIỆU ĐỂ GỌI ──────────────────────
 *
 * RPC nhận `p_exam_id` mặc định NULL để gộp XUYÊN QUA mọi đề em ấy đã luyện, theo
 * `(question_no, part)`. Nhưng `question_no` là số CỐ ĐỊNH theo cấu trúc TOEIC
 * (CLAUDE.md §3 — Part 5 luôn 101-130 ở MỌI đề), nên "câu 101 đề A" và "câu 101 đề B"
 * là hai câu khác nhau bị gộp thành một dòng nếu gọi không kèm đề — SAI, không phải
 * một lựa chọn hiển thị (ghi chú review M2 của phase 01). `student-practice.tsx` chịu
 * trách nhiệm luôn truyền một đề cụ thể cho hook này, không bao giờ "Tất cả".
 *
 * `hasSubmittedAttempt` do caller tính (đã có lượt ĐÃ NỘP cho đúng đề này chưa) —
 * cùng lý do `useQuestionStats`: gọi khi chưa có gì để đếm ra toàn số 0, trông như hệ
 * thống hỏng.
 */
export function usePracticeWeakQuestions(
  studentId: string | null,
  examId: string | null,
  hasSubmittedAttempt: boolean,
) {
  return useQuery({
    queryKey: ['teacher', 'practice-weak-questions', studentId ?? '', examId ?? ''],
    enabled: studentId !== null && examId !== null && hasSubmittedAttempt,
    queryFn: async (): Promise<PracticeWeakQuestion[]> => {
      const { data, error } = await supabase.rpc('practice_weak_questions', {
        p_student_id: studentId,
        p_exam_id: examId,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeWeakQuestion[]
    },
  })
}
