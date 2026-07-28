import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY. Xem .env.example.',
  )
}

/**
 * Chặn `service_role` key lọt vào bundle frontend.
 *
 * CLAUDE.md NEVER #7: key đó bypass toàn bộ RLS — rò một lần là NEVER #1 và #2
 * sụp cùng lúc. Đây là điểm sụp đổ duy nhất của cả mô hình bảo mật, nên nó
 * xứng đáng một kiểm tra lúc khởi động thay vì trông vào việc nhớ.
 *
 * Kiểm tra biến một sai lầm thảm hoạ thành một crash lúc `npm run dev`.
 */
function assertNotServiceRoleKey(candidate: string): void {
  // Định dạng secret key mới của Supabase.
  if (candidate.startsWith('sb_secret_')) {
    throw new Error(
      'PHÁT HIỆN SERVICE/SECRET KEY trong VITE_SUPABASE_ANON_KEY. ' +
        'Key này bypass toàn bộ RLS. Đổi sang publishable/anon key NGAY, ' +
        'và rotate key đã lộ trong Supabase dashboard.',
    )
  }

  // Định dạng publishable key mới — an toàn, không phải JWT.
  if (candidate.startsWith('sb_publishable_')) return

  // Định dạng JWT cũ: header.payload.signature
  const parts = candidate.split('.')
  if (parts.length !== 3) return // không phải JWT, để supabase-js tự báo lỗi

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as { role?: string }
    if (payload.role === 'service_role') {
      throw new Error(
        'PHÁT HIỆN SERVICE_ROLE KEY trong VITE_SUPABASE_ANON_KEY. ' +
          'Key này bypass toàn bộ RLS và đọc được cột correct_answer. ' +
          'Đổi sang anon key NGAY, và rotate key đã lộ trong Supabase dashboard.',
      )
    }
  } catch (err) {
    // Lỗi do chính ta ném ra thì phải bay tiếp; lỗi parse thì bỏ qua.
    if (err instanceof Error && err.message.startsWith('PHÁT HIỆN')) throw err
  }
}

assertNotServiceRoleKey(key)

/**
 * Client dùng anon key. Chỉ phục vụ:
 *   - Auth của GV
 *   - Các bảng GV được RLS cho phép (exams, students, exam_attempts)
 *
 * KHÔNG dùng client này để đọc `questions` — bảng đó deny-all với anon
 * (CLAUDE.md NEVER #2). Đề đi qua Edge Function.
 */
export const supabase = createClient(url, key)
