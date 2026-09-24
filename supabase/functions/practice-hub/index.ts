/**
 * `practice-hub` — thẻ đề đang mở luyện tập: PHÂN TRANG + LỌC TAG + TÌM (phase 02).
 *
 * Viết lại contract cũ (danh sách phẳng, không phân trang, phase 01) — RPC
 * `practice_hub_page` (migration 20260925090000) GỘP lọc `is_disabled`/tag/tên đề,
 * gộp parts + has_listening + question_count, VÀ đếm tổng trong MỘT round-trip
 * (`count(*) over ()`), thay hẳn `practice_hub_exam_parts` (đã drop cùng
 * migration). KHÔNG còn `.from('questions')`/`.from('practice_attempts')…
 * in('exam_id')` nào cắt ngang nhiều đề ở đây — mọi phép gộp nằm trong RPC (Key
 * Insight 1, `verify:row-cap`).
 *
 * `practiceCount` (số lượt đã luyện của CHÍNH học sinh này) đã RỜI khỏi hub —
 * trang đề (`practice-exam`, phase 02) không cần số đó. `exam-practice-history.tsx`
 * vẫn hiển thị lịch sử qua `practice-history?action=list`, tách hẳn khỏi hub.
 *
 * `tags` của thanh lọc: `select id, name from tags order by name` — vài chục
 * hàng, không phân trang (Architecture, phase 02).
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

const PAGE_SIZE = 20
const MAX_PAGE = 1000
const MAX_QUERY_LEN = 100

type Body = {
  identityToken?: unknown
  page?: unknown
  tagId?: unknown
  q?: unknown
  listeningOnly?: unknown
}

type PageRow = {
  id: string
  title: string
  tags: { id: string; name: string }[]
  parts: number[]
  has_listening: boolean
  question_count: number
  total_count: number
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: Body
  try {
    body = ((await req.json()) ?? {}) as Body
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  // ── Validate tham số lọc TRƯỚC khi gọi RPC — dạng sai phải là 400, không phải
  // lọt tới Postgres rồi thành 500 khó hiểu. ──────────────────────────────────
  let page = 1
  if (body.page !== undefined) {
    if (
      typeof body.page !== 'number' ||
      !Number.isInteger(body.page) ||
      body.page < 1 ||
      body.page > MAX_PAGE
    ) {
      return json({ error: 'bad_request', message: 'page không hợp lệ.' }, 400)
    }
    page = body.page
  }

  let tagId: string | null = null
  if (body.tagId !== undefined && body.tagId !== null) {
    if (typeof body.tagId !== 'string' || !UUID_RE.test(body.tagId)) {
      return json({ error: 'bad_request', message: 'tagId không hợp lệ.' }, 400)
    }
    tagId = body.tagId
  }

  let q: string | null = null
  if (body.q !== undefined && body.q !== null) {
    if (typeof body.q !== 'string' || body.q.length > MAX_QUERY_LEN) {
      return json({ error: 'bad_request', message: 'q không hợp lệ.' }, 400)
    }
    q = body.q
  }

  let listeningOnly = false
  if (body.listeningOnly !== undefined) {
    if (typeof body.listeningOnly !== 'boolean') {
      return json({ error: 'bad_request', message: 'listeningOnly không hợp lệ.' }, 400)
    }
    listeningOnly = body.listeningOnly
  }

  const [tagsRes, pageRes] = await Promise.all([
    admin.from('tags').select('id, name').order('name'),
    admin.rpc('practice_hub_page', {
      p_tag_id: tagId,
      p_query: q,
      p_listening_only: listeningOnly,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
  ])

  if (tagsRes.error) {
    console.error(`practice-hub: doc tags loi ${tagsRes.error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (pageRes.error) {
    console.error(`practice-hub: goi practice_hub_page loi ${pageRes.error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  const rows = (pageRes.data ?? []) as PageRow[]

  return json({
    studentName: identity.fullName,
    tags: tagsRes.data ?? [],
    exams: rows.map((r) => ({
      id: r.id,
      title: r.title,
      tags: r.tags,
      parts: r.parts,
      hasListening: r.has_listening,
      questionCount: r.question_count,
    })),
    page,
    pageSize: PAGE_SIZE,
    // 0 hàng trả về (đề không khớp lọc) không mang theo `total_count` nào —
    // không phải lỗi, số trang lúc đó đúng là 0.
    total: rows[0]?.total_count ?? 0,
  })
})
