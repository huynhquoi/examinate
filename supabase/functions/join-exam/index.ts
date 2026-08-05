/**
 * `join-exam` — đổi (slug link, họ tên) thành token attempt.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * ĐÂY LÀ ENDPOINT GHI ĐẦU TIÊN MỞ CHO NGƯỜI VÔ DANH
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Trước function này, `anon` chỉ ghi được BÊN TRONG một attempt đã tồn tại
 * (`sync-answers` cần token). Function này TẠO ĐƯỢC HÀNG MỚI.
 *
 * Mọi phanh nằm ở RPC `join_exam_link`: `max_uses`, `expires_at`, `revoked_at`,
 * `is_published`, và `for update` trên hàng link. Function này KHÔNG được thêm
 * đường nào đi vòng qua chúng, và cũng KHÔNG tự kiểm lại — kiểm hai nơi thì hai
 * nơi sẽ lệch nhau, và bản lệch sẽ là bản không ai test.
 *
 * ─── VIỆC DUY NHẤT NÓ LÀM ──────────────────────────────────────────────────
 *
 * Dịch mã lỗi ASCII của RPC sang tiếng Việt. PostgREST 14.15 không serialize được
 * non-ASCII trong `raise exception` (HANDOFF §2), nên câu chữ cho học sinh phải
 * sinh ở tầng này. Toàn bộ tính đúng ở migration `20260805170000`.
 *
 * ─── KHÔNG DÙNG `rejectToken()` CHO MỌI LỖI ────────────────────────────────
 *
 * `start-attempt` từ chối chung chung vì ở đó mọi lỗi đều là "token sai". Ở đây
 * `NAME_NOT_IN_ROSTER` phải nói được ra: em ấy cần biết là gõ lại tên, không phải
 * đi gọi giáo viên. Bốn lý do của `LINK_INVALID` thì VẪN gộp — phân biệt là cho
 * người dò slug biết họ đang dò đúng hướng.
 *
 * ─── KHÔNG LOG TÊN HỌC SINH ────────────────────────────────────────────────
 *
 * Nhập lại đúng tên = vào lại bài cũ, nên tên LÀ credential. `console.error` chỉ
 * nhận mã lỗi; ghi tên vào log Supabase là ghi credential ra một nơi thứ hai.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (CLAUDE.md §4).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'

/**
 * Bảng dịch. Khoá là TOKEN trước dấu `:` đầu trong message của RPC — hợp đồng đó
 * có phép thử riêng ở `supabase/tests/join-exam-link.sql` (`want_join_error`).
 *
 * Là `const` map chứ không phải chuỗi `if`: thêm mã lỗi mà quên câu tiếng Việt thì
 * rơi vào nhánh 500 ồn ào, không phải vào một câu mặc định trông như đã xử lý.
 */
const ERRORS: Record<string, { status: number; error: string; message: string }> = {
  LINK_INVALID: {
    status: 403,
    error: 'link_invalid',
    // MỘT câu cho cả bốn lý do: không tồn tại / đã rút / hết hạn / đề chưa mở.
    message: 'Link không dùng được. Kiểm tra lại link giáo viên đã gửi.',
  },
  LINK_FULL: {
    status: 403,
    error: 'link_full',
    message: 'Link đã hết lượt vào. Báo giáo viên để nhận link mới.',
  },
  NAME_NOT_IN_ROSTER: {
    status: 404,
    error: 'name_not_in_roster',
    message:
      'Tên không có trong danh sách lớp. Gõ đúng họ tên như giáo viên đã nhập, có dấu.',
  },
  NAME_AMBIGUOUS: {
    status: 404,
    error: 'name_ambiguous',
    // KHÔNG nói tên nào, không nói em nào — tên là credential.
    message: 'Có hai bạn cùng tên trong danh sách. Báo giáo viên để tách ra.',
  },
}

/** Sai dạng dữ liệu → cùng một câu với link chết. Không nói rõ slug sai hay tên sai. */
const reject = (token: string) => {
  const e = ERRORS[token]
  return json({ error: e.error, message: e.message }, e.status)
}
const badInput = () => reject('LINK_INVALID')

const MAX_NAME_LENGTH = 120

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { slug?: unknown; name?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { slug, name } = body
  if (typeof slug !== 'string' || !UUID_RE.test(slug)) return badInput()
  if (typeof name !== 'string') return badInput()

  // Chặn ở đây, KHÔNG để tới DB: một `name` 5000 ký tự chỉ tốn một seq scan trên
  // roster rồi cũng không khớp gì.
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) return badInput()

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // Edge Function runtime tự cấp biến này — không cấu hình tay (NEVER #7).
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { data, error } = await admin.rpc('join_exam_link', {
    p_slug: slug,
    p_name: trimmed,
  })

  if (error) {
    const token = (error.message ?? '').split(':')[0].trim()
    const known = ERRORS[token]
    if (known) return json({ error: known.error, message: known.message }, known.status)

    // Mã lạ = RPC đổi mà bảng dịch không đổi theo, hoặc DB thật sự lỗi. Log MÃ, không
    // log tên. `error.message` của PostgREST không chứa tên học sinh — nó chứa message
    // do `raise` sinh ra, và mọi `raise` trong RPC đều không nhắc tên.
    console.error(`join_exam_link that bai: ${error.code ?? '?'} ${error.message ?? '?'}`)
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  const out = (data ?? {}) as { token?: unknown; rejoined?: unknown }
  if (typeof out.token !== 'string') {
    console.error('join_exam_link tra ve payload thieu token')
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  return json({ token: out.token, rejoined: out.rejoined === true })
})
