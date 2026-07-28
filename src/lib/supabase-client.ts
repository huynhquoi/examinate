import { createClient } from '@supabase/supabase-js'
import { assertAnonKey } from './assert-anon-key'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error(
    'Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY. Xem .env.example.',
  )
}

// Biến một sai lầm thảm hoạ thành một crash lúc khởi động. Xem assert-anon-key.ts.
assertAnonKey(key)

/**
 * Client dùng anon key. Chỉ phục vụ:
 *   - Auth của GV
 *   - Các bảng GV được RLS cho phép (exams, students, exam_attempts)
 *
 * KHÔNG dùng client này để đọc `questions` — bảng đó deny-all với anon
 * (CLAUDE.md NEVER #2). Đề đi qua Edge Function.
 */
export const supabase = createClient(url, key)
