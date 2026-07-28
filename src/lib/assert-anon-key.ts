/**
 * Chặn `service_role` / secret key lọt vào bundle frontend.
 *
 * CLAUDE.md NEVER #7: key đó bypass toàn bộ RLS — rò một lần là NEVER #1 và #2
 * sụp cùng lúc. Đây là điểm sụp đổ duy nhất của cả mô hình bảo mật, nên nó
 * xứng đáng một kiểm tra lúc khởi động thay vì trông vào việc nhớ.
 *
 * Hàm thuần, tách riêng để test được bằng node (guard nằm trong
 * supabase-client.ts thì chỉ chạy lúc module load trong browser).
 */

const PREFIX = 'PHÁT HIỆN KEY SAI:'

/** Ném lỗi nếu `key` là service_role JWT hoặc secret key. */
export function assertAnonKey(key: string): void {
  // Định dạng secret key mới của Supabase.
  if (key.startsWith('sb_secret_')) {
    throw new Error(
      `${PREFIX} sb_secret_* trong VITE_SUPABASE_ANON_KEY. ` +
        'Key này bypass toàn bộ RLS. Đổi sang publishable/anon key NGAY, ' +
        'và rotate key đã lộ trong Supabase dashboard.',
    )
  }

  // Định dạng publishable key mới — an toàn, không phải JWT.
  if (key.startsWith('sb_publishable_')) return

  // Định dạng JWT cũ: header.payload.signature
  const parts = key.split('.')
  if (parts.length !== 3) return // không phải JWT, để supabase-js tự báo lỗi

  let role: string | undefined
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    role = (JSON.parse(atob(base64)) as { role?: string }).role
  } catch {
    return // payload không decode được — không phải JWT hợp lệ, bỏ qua
  }

  if (role === 'service_role') {
    throw new Error(
      `${PREFIX} service_role JWT trong VITE_SUPABASE_ANON_KEY. ` +
        'Key này bypass toàn bộ RLS và đọc được cột correct_answer. ' +
        'Đổi sang anon key NGAY, và rotate key đã lộ trong Supabase dashboard.',
    )
  }
}
