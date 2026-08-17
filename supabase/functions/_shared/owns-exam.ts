/**
 * "Đề này có phải của GV đang gọi không" — phép kiểm mà MỌI action của GV đều phải làm.
 *
 * Dùng chung giữa `edit-exam` (bốn action: read/save-group/upload-media/regrade) và
 * `delete-exam`. Thiếu nó ở bất kỳ đường nào:
 *   · `read`         → mọi tài khoản đăng nhập đọc được đáp án của mọi đề
 *   · `save-group`   → GV A sửa được đề của GV B (RPC vẫn chặn, nhưng lỗi hiện thành
 *                      500 khó hiểu thay vì 403 đúng nghĩa)
 *   · `upload-media` → GV A upload file vào thư mục đề của GV B
 *   · `regrade`      → GV A đổi điểm học sinh của GV B
 *   · `delete-exam`  → GV A xoá được đề (và media) của GV B
 *
 * Một hàm một dòng ở một chỗ thì các function trên đều kiểm bằng cùng một hình dạng.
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
