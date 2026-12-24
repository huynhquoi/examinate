import { createClient } from 'npm:@supabase/supabase-js@2'
import { assertPayloadKeysSubset } from '../_shared/dictation-payload.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

const PAGE_SIZE = 20
// Page cap keeps the offset bounded.
const MAX_PAGE = 1000

// Allowlist: the RPC never selects transcript/dictation_template, this guards against future drift.
const SEGMENT_KEYS = [
  'groupId', 'examId', 'examTitle', 'part', 'seq', 'audioDurationSeconds', 'attempts', 'best',
]

type Body = { identityToken?: unknown; part?: unknown; unattemptedOnly?: unknown; page?: unknown }

type SegmentRow = {
  group_id: string
  exam_id: string
  exam_title: string
  part: number
  seq: number
  audio_duration_seconds: number | null
  attempt_count: number
  best_correct: number | null
  best_total: number | null
  total_count: number
}

const bad = (message: string) => json({ error: 'bad_request', message }, 400)

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: Body
  try {
    body = ((await req.json()) ?? {}) as Body
  } catch {
    return bad('Body phải là JSON.')
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  let part: number | null = null
  if (body.part !== undefined && body.part !== null) {
    if (typeof body.part !== 'number' || !Number.isInteger(body.part) || body.part < 1 || body.part > 4) {
      return bad('part không hợp lệ.')
    }
    part = body.part
  }

  let unattemptedOnly = false
  if (body.unattemptedOnly !== undefined && body.unattemptedOnly !== null) {
    if (typeof body.unattemptedOnly !== 'boolean') return bad('unattemptedOnly không hợp lệ.')
    unattemptedOnly = body.unattemptedOnly
  }

  let page = 1
  if (body.page !== undefined) {
    if (typeof body.page !== 'number' || !Number.isInteger(body.page) || body.page < 1 || body.page > MAX_PAGE) {
      return bad('page không hợp lệ.')
    }
    page = body.page
  }

  const { data, error } = await admin.rpc('dictation_segments_page', {
    p_student_id: identity.studentId,
    p_part: part,
    p_unattempted_only: unattemptedOnly,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  if (error) {
    console.error(`dictation-segments: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  const rows = (data ?? []) as SegmentRow[]
  const segments = rows.map((r) => {
    const segment = {
      groupId: r.group_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      part: r.part,
      seq: r.seq,
      audioDurationSeconds: r.audio_duration_seconds,
      attempts: r.attempt_count,
      best:
        r.best_correct !== null && r.best_total !== null
          ? { correct: r.best_correct, total: r.best_total }
          : null,
    }
    assertPayloadKeysSubset(segment, SEGMENT_KEYS)
    return segment
  })

  return json({ segments, page, pageSize: PAGE_SIZE, total: Number(rows[0]?.total_count ?? 0) })
})
