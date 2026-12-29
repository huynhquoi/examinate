import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from './http.ts'

// Fails closed: a failed read must stop the delete, which removes media before the FK could refuse.
export async function rejectIfAssigned(
  admin: SupabaseClient,
  column: 'exam_id' | 'book_id',
  id: string,
): Promise<Response | null> {
  const { data, error } = await admin.from('assignments').select('classes(name)').eq(column, id)
  if (error) {
    console.error(`doc bai giao loi ${error.code ?? '?'}`)
    return json({ error: 'db_error', message: 'Không kiểm tra được bài giao. Chưa xoá gì.' }, 500)
  }
  const names = [...new Set((data as unknown as { classes: { name: string } }[]).map((a) => a.classes.name))].sort()
  if (names.length === 0) return null
  const what = column === 'exam_id' ? 'Đề' : 'Sổ'
  return json(
    {
      error: 'has_assignments',
      message:
        `${what} này đang được giao cho lớp ${names.join(', ')} nên không xoá được. ` +
        `Xoá bài giao ở trang lớp trước, hoặc ẩn ${what.toLowerCase()} khỏi học viên.`,
    },
    409,
  )
}
