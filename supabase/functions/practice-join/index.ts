/**
 * `practice-join` — đổi (họ tên khớp roster) thành token luyện tập, TÁI DÙNG cho
 * MỌI đề (khác `join-exam`: một token/đề).
 *
 * ĐÂY LÀ ENDPOINT GHI THỨ HAI mở cho `anon` (sau `join-exam`). Phanh KHÔNG nằm ở
 * `verify_jwt`: nó nằm ở `unique (student_id)` trên `practice_identity_tokens` —
 * xem migration `20260805180000_practice_mode.sql` và phase 01.
 *
 * KHÔNG LOG TÊN HỌC SINH — tên là credential (CLAUDE.md §4), cùng lý do `join-exam`.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { PRACTICE_ERRORS, practiceErrorResponse } from '../_shared/practice-errors.ts'

const MAX_NAME_LENGTH = 120

/** Sai dạng dữ liệu → cùng câu với tên không khớp roster. Không nói rõ vì sao. */
const badInput = () => {
  const e = PRACTICE_ERRORS.NAME_NOT_IN_ROSTER
  return json({ error: e.error, message: e.message }, e.status)
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { name?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { name } = body
  if (typeof name !== 'string') return badInput()

  // Chặn ở đây, KHÔNG để tới DB: một `name` 5000 ký tự chỉ tốn một seq scan trên
  // roster rồi cũng không khớp gì.
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) return badInput()

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { data, error } = await admin.rpc('practice_identify', { p_name: trimmed })

  if (error) {
    const known = practiceErrorResponse(error.message)
    if (known) return known
    // Log MÃ, không log tên — `error.message` của RPC không bao giờ chứa tên (xem
    // các `raise` trong `practice_identify`).
    console.error(`practice_identify that bai: ${error.code ?? '?'} ${error.message ?? '?'}`)
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  const out = (data ?? {}) as { token?: unknown; fullName?: unknown }
  if (typeof out.token !== 'string' || typeof out.fullName !== 'string') {
    console.error('practice_identify tra ve payload thieu token/fullName')
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  return json({ identityToken: out.token, studentName: out.fullName })
})
