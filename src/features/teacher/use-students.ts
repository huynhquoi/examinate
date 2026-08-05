/**
 * CRUD `students` bằng TanStack Query — CHỈ trong subtree `/teacher` (CLAUDE.md §7).
 *
 * Ở đây TanStack Query đúng phạm trù: nguồn sự thật LÀ server, cache invalidation
 * là vấn đề thật (thêm HS ở form → bảng phải cập nhật). Ngược lại hoàn toàn với
 * trang thi, nơi nguồn sự thật là localStorage nên nó lệch phạm trù.
 *
 * Dùng `supabase` (publishable key + session GV), KHÔNG dùng service_role: RLS
 * `created_by = auth.uid()` là hàng rào thật, và bypass nó ở client là mở toang.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { ParsedStudent } from './parse-student-lines'

export type Student = {
  id: string
  full_name: string
  student_code: string | null
  class_label: string | null
  created_at: string
}

const STUDENTS_KEY = ['teacher', 'students'] as const

export function useStudents() {
  return useQuery({
    queryKey: STUDENTS_KEY,
    queryFn: async (): Promise<Student[]> => {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, student_code, class_label, created_at')
        .order('full_name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Student[]
    },
  })
}

/** Thêm một HS từ form. */
export function useAddStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      fullName: string
      studentCode: string | null
      classLabel: string | null
    }) => {
      const { data: auth } = await supabase.auth.getUser()
      const userId = auth.user?.id
      if (!userId) throw new Error('Chưa đăng nhập.')

      const { error } = await supabase.from('students').insert({
        full_name: input.fullName,
        student_code: input.studentCode,
        class_label: input.classLabel,
        // RLS `with check (created_by = auth.uid())` sẽ từ chối nếu thiếu/sai.
        created_by: userId,
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

/**
 * Ghi nhiều HS trong MỘT lần insert.
 *
 * Một `insert` với mảng thay vì 30 lần gọi: 30 round-trip trên mạng chậm là chờ
 * thật, và nửa đường lỗi thì GV không biết em nào đã vào em nào chưa. Một câu thì
 * Postgres bảo đảm all-or-nothing.
 */
export function useBulkAddStudents() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (students: ParsedStudent[]): Promise<number> => {
      if (students.length === 0) return 0
      const { data: auth } = await supabase.auth.getUser()
      const userId = auth.user?.id
      if (!userId) throw new Error('Chưa đăng nhập.')

      const { error } = await supabase.from('students').insert(
        students.map((s) => ({
          full_name: s.fullName,
          student_code: s.studentCode,
          class_label: s.classLabel,
          created_by: userId,
        })),
      )
      if (error) throw new Error(error.message)
      return students.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

/**
 * Sửa thông tin một HS TẠI CHỖ.
 *
 * ─── VÌ SAO KHÔNG CÒN LÀ "XOÁ RỒI THÊM LẠI" ────────────────────────────────
 *
 * Ghi chú cũ ở đây nói gõ sai tên thì xoá rồi thêm lại, và điều đó ĐÚNG với em chưa
 * có lượt thi nào. Nó hỏng khi em đó đã có attempt ở đề trước: FK
 * `exam_attempts.student_id ... on delete restrict` chặn xoá (cố ý — xoá HS mà mất
 * điểm là không chấp nhận được). Lớp thi nhiều đề mock là chuyện thường.
 *
 * Từ khi có link lớp thì nó thành đường CHẶN: học sinh vào bài bằng cách nhập họ tên
 * khớp CHÍNH XÁC hàng trong bảng này, nên một cái tên gõ lệch dấu là em ấy đứng ngoài
 * giữa buổi thi và không có đường nào sửa.
 */
export function useUpdateStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      id: string
      fullName: string
      studentCode: string | null
      classLabel: string | null
    }) => {
      const { error } = await supabase
        .from('students')
        .update({
          full_name: input.fullName,
          student_code: input.studentCode,
          class_label: input.classLabel,
        })
        .eq('id', input.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}

export function useDeleteStudent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('students').delete().eq('id', id)
      if (error) {
        // FK `exam_attempts.student_id ... on delete restrict` chặn xoá HS còn bài
        // thi — cố ý (xoá HS mà mất điểm là không chấp nhận được). Dịch mã lỗi
        // Postgres thành câu GV hiểu được, thay vì ném nguyên văn ra UI.
        if (error.code === '23503') {
          throw new Error(
            'Học sinh này đã có lượt thi nên không xoá được. ' +
              'Xoá lượt thi trước, hoặc để nguyên để giữ điểm.',
          )
        }
        throw new Error(error.message)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: STUDENTS_KEY }),
  })
}
