/**
 * Chặn key có quyền cao lọt vào bundle frontend.
 *
 * CLAUDE.md NEVER #7: `service_role` / secret key bypass toàn bộ RLS — rò một
 * lần là NEVER #1 và #2 sụp cùng lúc. Đây là điểm sụp đổ duy nhất của cả mô hình
 * bảo mật, nên nó xứng đáng một kiểm tra lúc khởi động thay vì trông vào việc nhớ.
 *
 * BỐN LOẠI KEY của Supabase (tháng 7/2026):
 *
 *   sb_publishable_*    an toàn cho client   ← nên dùng
 *   sb_secret_*         BACKEND ONLY         ← chặn
 *   anon         (JWT)  an toàn cho client   ← legacy, deprecate cuối 2026
 *   service_role (JWT)  BACKEND ONLY         ← chặn
 *
 * Legacy JWT key vẫn chạy song song, nhưng Supabase sẽ deprecate cuối 2026.
 * Hàm này nhận cả hai định dạng để không vỡ ở giai đoạn chuyển tiếp.
 *
 * Ghi chú: `sb_secret_*` còn có browser-detection phía Supabase (trả 401 nếu bị
 * dùng từ frontend). Guard này là lớp ĐẦU, không phải lớp duy nhất — nhưng nó báo
 * lỗi lúc `npm run dev` chứ không phải lúc học sinh đang thi.
 *
 * Hàm thuần, tách riêng để test được bằng node (guard nằm trong
 * supabase-client.ts thì chỉ chạy lúc module load trong browser).
 */

const PREFIX = 'PHÁT HIỆN KEY SAI:'

/** Ném lỗi nếu `key` là secret key hoặc service_role JWT. */
export function assertClientSafeKey(key: string): void {
  // Định dạng secret key mới.
  if (key.startsWith('sb_secret_')) {
    throw new Error(
      `${PREFIX} sb_secret_* trong biến môi trường của frontend. ` +
        'Key này bypass toàn bộ RLS. Đổi sang sb_publishable_* NGAY, ' +
        'và rotate key đã lộ trong Supabase dashboard.',
    )
  }

  // Định dạng publishable mới — an toàn, không phải JWT.
  if (key.startsWith('sb_publishable_')) return

  // Định dạng JWT legacy: header.payload.signature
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
      `${PREFIX} service_role JWT trong biến môi trường của frontend. ` +
        'Key này bypass toàn bộ RLS và đọc được cột correct_answer. ' +
        'Đổi sang sb_publishable_* NGAY, và rotate key đã lộ trong Supabase dashboard.',
    )
  }
}