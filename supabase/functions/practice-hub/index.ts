import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

const PAGE_SIZE = 20
// Page cap keeps the offset bounded.
const MAX_PAGE = 1000
const MAX_QUERY_LEN = 100
const VISIBLE_IDS_CAP = 1000

type Body = {
  identityToken?: unknown
  page?: unknown
  tagId?: unknown
  q?: unknown
  listeningOnly?: unknown
}

type TagRow = { id: string; name: string; exam_count: number }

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

  const identity = await resolveIdentity(admin, req, body.identityToken)
  if (!identity.ok) return rejectIdentity()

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

  const [tagsRes, pageRes, visibleRes] = await Promise.all([
    admin.rpc('practice_hub_tags', { p_listening_only: listeningOnly }),
    admin.rpc('practice_hub_page', {
      p_tag_id: tagId,
      p_query: q,
      p_listening_only: listeningOnly,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    // Unfiltered visible ids: lets the client count overview stats without hidden exams.
    admin.from('exams').select('id').eq('is_disabled', false).limit(VISIBLE_IDS_CAP),
  ])

  // Chip counts are decoration: on RPC failure fall back to plain tags without examCount.
  let tags: { id: string; name: string; examCount?: number }[]
  if (tagsRes.error) {
    console.error(`practice-hub: goi practice_hub_tags loi ${tagsRes.error.code ?? '?'}`)
    const plain = await admin.from('tags').select('id, name').order('name')
    if (plain.error) {
      console.error(`practice-hub: doc tags loi ${plain.error.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
    tags = (plain.data ?? []) as { id: string; name: string }[]
  } else {
    tags = ((tagsRes.data ?? []) as TagRow[]).map((t) => ({ id: t.id, name: t.name, examCount: t.exam_count }))
  }
  if (pageRes.error) {
    console.error(`practice-hub: goi practice_hub_page loi ${pageRes.error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  // Overview is decoration like the chip counts: a failed read hides it instead of failing the page.
  let visibleExamIds: string[] = []
  if (visibleRes.error) {
    console.error(`practice-hub: doc id de hien loi ${visibleRes.error.code ?? '?'}`)
  } else {
    visibleExamIds = ((visibleRes.data ?? []) as { id: string }[]).map((r) => r.id)
  }

  const rows = (pageRes.data ?? []) as PageRow[]

  return json({
    studentName: identity.fullName,
    tags,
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
    total: rows[0]?.total_count ?? 0,
    totalAll: visibleExamIds.length,
    visibleExamIds,
  })
})
