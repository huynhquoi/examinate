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
 * ─── YÊU CẦU JWT ───────────────────────────────────────────────────────────
 *
 * Giống `import-exam`: không có entry trong `config.toml` nên giữ mặc định
 * `verify_jwt = true`. Đây là function của GIÁO VIÊN.
 *
 * ─── PHASE 01: BỎ CHẤM LẠI (`remap_scaled_scores`) ──────────────────────────
 *
 * Hàm đó chấm lại điểm đã LƯU trên bảng lượt thi thử cũ — bảng đã bị drop cùng
 * chế độ thi thử. Luyện tập không có khái niệm "điểm cũ cần chấm lại": `practice_attempts`
 * chấm ngay lúc nộp (`grade_practice_attempt`), và lịch sử cũ giữ nguyên điểm đã
 * chấm tại thời điểm đó dù bảng quy đổi đổi sau này (A2 — is_correct ghi lúc nộp,
 * không tính lại theo bảng mới). `save` giờ chỉ ghi, không còn gọi RPC nào khác.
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

  return json({ ok: true, saved: rows.length })
})
