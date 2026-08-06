/**
 * `identityToken` → (student_id, full_name), dùng chung bởi `practice-hub`,
 * `practice-start`, `practice-submit`.
 *
 * MỘT chỗ duy nhất cập nhật `last_seen_at` — để `practice-hub` không phải nhớ làm.
 *
 * Kiểm `UUID_RE` TRƯỚC khi query: chặn dò bằng chuỗi rác, tránh lỗi cast ở DB (cùng
 * lý do `token` ở `start-attempt`/`get-result`).
 *
 * KHÔNG log tên học sinh ở đây hay ở bất kỳ caller nào — tên là credential
 * (CLAUDE.md §4: nhập lại đúng tên = vào lại bài cũ).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from './http.ts'

export type IdentityResult = { ok: true; studentId: string; fullName: string } | { ok: false }

/**
 * MỘT thông điệp duy nhất cho: token rác, token không tồn tại, VÀ (ở `practice-submit`)
 * lượt luyện thuộc em khác. Không phân biệt là cho người dò token biết họ đang dò
 * đúng hướng — cùng nguyên tắc `rejectToken()` ở `_shared/http.ts`.
 */
export const rejectIdentity = () =>
  json(
    { error: 'invalid_identity', message: 'Không xác định được học sinh. Vào lại bằng tên.' },
    403,
  )

export async function resolveIdentity(
  supabase: SupabaseClient,
  token: unknown,
): Promise<IdentityResult> {
  if (typeof token !== 'string' || !UUID_RE.test(token)) return { ok: false }

  const { data: row, error } = await supabase
    .from('practice_identity_tokens')
    .select('student_id')
    .eq('token', token)
    .maybeSingle()
  if (error || !row) return { ok: false }

  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('full_name')
    .eq('id', row.student_id)
    .maybeSingle()
  if (studentError || !student) return { ok: false }

  // Cập nhật mốc hoạt động. Không chặn việc trả kết quả nếu ghi thất bại — biết
  // học sinh còn hoạt động là tiện ích phụ, không phải điều kiện để định danh hợp lệ.
  const { error: touchError } = await supabase
    .from('practice_identity_tokens')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('token', token)
  if (touchError) {
    console.error(`resolveIdentity: cap nhat last_seen_at loi ${touchError.code ?? '?'}`)
  }

  return { ok: true, studentId: row.student_id, fullName: student.full_name }
}
