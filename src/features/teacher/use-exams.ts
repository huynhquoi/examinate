/**
 * Đề của GV: danh sách + công tắc ẩn/hiện (`is_disabled`).
 *
 * Không cần Edge Function: RLS "GV toàn quyền trên đề của mình"
 * (`created_by = auth.uid()`) đã cho `authenticated` đọc/ghi `exams` qua PostgREST.
 * Thêm một Edge Function ở đây chỉ là một lớp không làm gì.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'

export type TeacherExam = {
  id: string
  title: string
  /** GV ẩn đề khỏi học viên. Mặc định hiện ngay khi tạo (`default false`). */
  is_disabled: boolean
  created_at: string
  /** Tag gắn trên đề (phase 02) — cho chip ở `exam-row.tsx`. */
  tags: { id: string; name: string }[]
}

/** Hàng thô PostgREST trả về — `exam_tags` là MỘT-NHIỀU từ `exams` (nhiều tag/đề),
 * mỗi hàng lồng `tags` MỘT-MỘT (FK `exam_tags.tag_id → tags.id`). */
type RawExamRow = {
  id: string
  title: string
  is_disabled: boolean
  created_at: string
  exam_tags: { tags: { id: string; name: string } | null }[] | null
}

export const EXAMS_KEY = ['teacher', 'exams'] as const

export function useExams() {
  return useQuery({
    queryKey: EXAMS_KEY,
    queryFn: async (): Promise<TeacherExam[]> => {
      const { data, error } = await supabase
        .from('exams')
        .select('id, title, is_disabled, created_at, exam_tags(tags(id,name))')
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      // `as unknown as` — kiểu supabase-js suy ra cho embed lồng (`exam_tags(tags(...))`)
      // không khớp hình dạng thật lúc runtime (to-one FK trả object, không phải mảng);
      // ép qua `unknown` trước, đúng gợi ý của chính trình biên dịch.
      return ((data ?? []) as unknown as RawExamRow[]).map((row) => ({
        id: row.id,
        title: row.title,
        is_disabled: row.is_disabled,
        created_at: row.created_at,
        tags: (row.exam_tags ?? [])
          .map((et) => et.tags)
          .filter((tag): tag is { id: string; name: string } => tag !== null),
      }))
    },
  })
}

/**
 * Ẩn / hiện một đề khỏi học viên.
 *
 * HIỆN đề nghĩa là mọi học viên đã định danh xem được đề, đáp án, giải thích và
 * (nếu có phần nghe Part 3/4) transcript qua mục Luyện nghe điền từ — không cần GV mở
 * gì thêm nữa. Đó là lý do UI (`ExamVisibilityToggle`) bắt xác nhận ở chiều HIỆN,
 * không phải chiều ẨN.
 */
export function useSetExamDisabled() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { examId: string; disabled: boolean }): Promise<void> => {
      const { error } = await supabase
        .from('exams')
        .update({ is_disabled: input.disabled })
        .eq('id', input.examId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: EXAMS_KEY }),
  })
}
