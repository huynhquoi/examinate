/**
 * `score-conversion` — GV xem và sửa bảng quy đổi điểm.
 *
 * ─── VÌ SAO PHẢI QUA EDGE FUNCTION, KHÔNG PHẢI THÊM RLS POLICY ─────────────
 *
 * Migration RLS nói thẳng: `score_conversion` deny-all với `anon` và
 * `authenticated`, "đừng thêm policy nào cho 4 bảng trên — thứ cần là một Edge
 * Function, không phải một policy". Và `authenticated` không được cấp quyền nào
 * trên bảng, nên client có policy cũng vẫn không đọc nổi.
 *
 * Thêm nữa việc chấm lại điểm (`remap_scaled_scores`) chỉ cấp EXECUTE cho
 * `service_role` — không có đường nào khác ngoài đây.
 *
 * ─── YÊU CẦU JWT ───────────────────────────────────────────────────────────
 *
 * Giống `import-exam`: không có entry trong `config.toml` nên giữ mặc định
 * `verify_jwt = true`. Đây là function của GIÁO VIÊN.
 *
 * ─── LƯU LÀ CHẤM LẠI, KHÔNG CHỈ LÀ GHI ─────────────────────────────────────
 *
 * Sửa một ô trong bảng mà điểm đã chấm giữ nguyên thì bảng và bảng điểm nói hai
 * điều khác nhau, và không ai biết bên nào đúng. Nên `save` luôn chạy
 * `remap_scaled_scores()` ngay sau khi ghi, trong cùng một lời gọi.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  type ScoreRow,
  validateScoreRows,
} from '../../../src/lib/validate-score-conversion.ts'
import { handlePreflight, json } from '../_shared/http.ts'

/** 202 dòng là toàn bộ bảng. Nhiều hơn nghĩa là client gửi rác. */
const MAX_ROWS = 202

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = new URL(req.url).searchParams.get('action') ?? 'read'
  if (action !== 'read' && action !== 'save') {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  // `verify_jwt = true` chặn request không token, nhưng KHÔNG nói token của ai.
  const asTeacher = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    },
  )
  const { data: userData } = await asTeacher.auth.getUser()
  if (!userData?.user?.id) {
    return json({ error: 'unauthorized', message: 'Cần đăng nhập bằng tài khoản giáo viên.' }, 401)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── action=read ───────────────────────────────────────────────────────────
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

  // ── action=save ───────────────────────────────────────────────────────────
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

  // Validate Ở SERVER bằng ĐÚNG bộ luật importer CSV dùng. Client đã kiểm rồi,
  // nhưng client là thứ sửa được — và đây là cửa duy nhất vào bảng.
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

  // Chấm lại NGAY. Bảng đã đổi mà điểm cũ ở lại là hai nguồn sự thật mâu thuẫn.
  const { data: regraded, error: remapErr } = await admin.rpc('remap_scaled_scores')
  if (remapErr) {
    return json(
      {
        error: 'regrade_failed',
        message:
          `Bảng ĐÃ lưu nhưng chấm lại thất bại: ${remapErr.message}. ` +
          'Điểm cũ vẫn theo bảng cũ — lưu lại lần nữa để thử chấm lại.',
      },
      500,
    )
  }

  return json({ ok: true, saved: rows.length, regraded: regraded ?? 0 })
})
