import { createClient } from '@supabase/supabase-js'
import { assertClientSafeKey } from './assert-client-safe-key'

const url = import.meta.env.VITE_SUPABASE_URL

/**
 * Nhận CẢ HAI tên biến, ưu tiên `PUBLISHABLE_KEY`.
 *
 * Vì sao cả hai:
 *   - Dashboard Supabase (Connect → React/Vite) sinh ra `VITE_SUPABASE_PUBLISHABLE_KEY`
 *     với key `sb_publishable_*`. Copy-paste thẳng từ đó phải chạy được.
 *   - `supabase status` của local stack in ra cả PUBLISHABLE_KEY lẫn ANON_KEY.
 *   - Legacy anon JWT sẽ bị Supabase deprecate cuối 2026 — chấp nhận cả hai để
 *     không vỡ ở giai đoạn chuyển tiếp, và để đổi sang publishable không cần
 *     sửa code.
 */
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY. Xem .env.example.',
  )
}

// Biến một sai lầm thảm hoạ thành một crash lúc khởi động.
// Xem assert-client-safe-key.ts.
assertClientSafeKey(key)

/**
 * Client dùng publishable/anon key. Chỉ phục vụ:
 *   - Auth của GV
 *   - Các bảng GV được RLS cho phép (exams, students)
 *
 * KHÔNG dùng client này để đọc `questions`/`question_groups` — hai bảng đó deny-all
 * và anon không có GRANT nào (CLAUDE.md NEVER #2). Đề đi qua Edge Function.
 */
export const supabase = createClient(url, key)
