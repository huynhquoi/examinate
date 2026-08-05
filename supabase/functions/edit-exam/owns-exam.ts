/**
 * "Đề này có phải của GV đang gọi không" — phép kiểm mà BỐN action đều phải làm.
 *
 * Tách thành file riêng vì đây là thứ không được phép quên ở bất kỳ action nào:
 *   · `read`         thiếu nó → mọi tài khoản đăng nhập đọc được đáp án của mọi đề
 *   · `save-group`   thiếu nó → GV A sửa được đề của GV B (RPC vẫn chặn, nhưng lỗi
 *                     sẽ hiện dưới dạng 500 khó hiểu thay vì 403 đúng nghĩa)
 *   · `upload-media` thiếu nó → GV A upload file vào thư mục đề của GV B
 *   · `regrade`      thiếu nó → GV A đổi điểm học sinh của GV B
 *
 * Một hàm một dòng ở một chỗ thì `verify:edit-exam` kiểm được cả bốn đường bằng
 * cùng một hình dạng phép thử.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export async function ownsExam(
  admin: SupabaseClient,
  examId: string,
  teacherId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('created_by', teacherId)
    .maybeSingle()

  // FAIL-CLOSED. Lỗi tạm thời mà đoán "chắc là của mình" thì đúng lúc DB chập chờn
  // là lúc quyền sở hữu ngừng có tác dụng.
  if (error) {
    console.error(`ownsExam: query thất bại — ${error.message}`)
    return false
  }
  return data !== null
}
