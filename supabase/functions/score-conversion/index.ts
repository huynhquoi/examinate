import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  type ScoreRow,
  validateScoreRows,
} from '../../../src/lib/validate-score-conversion.ts'
import { handlePreflight, json } from '../_shared/http.ts'

const MAX_ROWS = 202

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = new URL(req.url).searchParams.get('action') ?? 'read'
  if (action !== 'read' && action !== 'save') {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  const asTeacher = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    },
  )
  const { data: userData } = await asTeacher.auth.getUser()
  // Teacher auth is required for both read and save.
  if (!userData?.user?.id) {
    return json({ error: 'unauthorized', message: 'Cần đăng nhập bằng tài khoản giáo viên.' }, 401)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  if (action === 'read') {
    const { data, error } = await admin
      .from('score_conversion')
      .select('section, raw_correct, scaled')
      .order('section')
      .order('raw_correct')
    if (error) {
      return json({ error: 'db_error', message: `Đọc bảng thất bại: ${error.message}` }, 500)
    }
    const rows = (data ?? []) as ScoreRow[]
    return json({ rows, issues: rows.length === 0 ? [] : validateScoreRows(rows) })
  }

  let rows: ScoreRow[]
  try {
    const body = await req.json()
    rows = Array.isArray(body?.rows) ? body.rows : []
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  if (rows.length === 0 || rows.length > MAX_ROWS) {
    return json(
      { error: 'bad_request', message: `Cần 1–${MAX_ROWS} dòng, nhận ${rows.length}.` },
      400,
    )
  }

  const issues = validateScoreRows(rows)
  if (issues.length > 0) {
    return json({ ok: false, issues }, 400)
  }

  const { error: upsertErr } = await admin
    .from('score_conversion')
    .upsert(rows, { onConflict: 'section,raw_correct' })
  if (upsertErr) {
    return json({ error: 'db_error', message: `Ghi bảng thất bại: ${upsertErr.message}` }, 500)
  }

  return json({ ok: true, saved: rows.length })
})
