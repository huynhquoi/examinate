/**
 * `practice-start` — mở/resume một lượt luyện tập, trả đề CHO PHẠM VI ĐÃ CHỌN,
 * KHÔNG đáp án.
 *
 * Đi qua ĐÚNG cổng `fetchExamForClient` như `start-attempt` — NEVER #1 không có bề
 * mặt mới ở đường luyện tập.
 *
 * KHÔNG tự kiểm `is_disabled` — cờ đó nằm trong RPC `practice_start_attempt`.
 * Kiểm ở đây nữa là hai nơi kiểm, và hai nơi sẽ lệch (cùng nguyên tắc `join-exam`
 * với `max_uses`, trước khi cả hai bị gỡ ở phase 01).
 *
 * KHÔNG có `intro`/`timing`/`savedAnswers`/`stallCreditSeconds` — luyện tập không
 * có deadline server, ba thứ đó thuộc bộ máy đồng hồ thi thật (§6/§7). Thêm vào
 * đây là mở đường nối luyện tập vào `attempt_deadlines`.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { assertNoSecretsInPayload } from '../_shared/assert-no-secrets.ts'
import { fetchExamForClient } from '../_shared/exam-payload.ts'
import { LISTENING_PARTS, READING_PARTS, filterToParts } from '../_shared/exam-sections.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const ALL_PARTS = [...LISTENING_PARTS, ...READING_PARTS]

const badRequest = (message: string) => json({ error: 'bad_request', message }, 400)

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    examId?: unknown
    scope?: unknown
    parts?: unknown
    selfTimerSeconds?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, examId, scope, parts, selfTimerSeconds } = body

  // ── Kiểm dạng dữ liệu TRƯỚC khi tới RPC ────────────────────────────────────
  // Không kiểm nghiệp vụ: "scope phải là full/part", "part có nằm 1..7", "parts có
  // rỗng/trùng/chưa sắp không" đều là việc của `practice_start_attempt` — nó đã
  // trả BAD_SCOPE/PART_EMPTY đúng khuôn `TOKEN: mo ta`, và tự chuẩn hoá (sắp +
  // bỏ trùng). Ở đây CHỈ chặn những dạng dữ liệu mà Postgres sẽ ném lỗi cast THÔ
  // (không theo khuôn đó) nếu lọt xuống RPC — vd `parts` không phải mảng số.
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return badRequest('Thiếu hoặc sai định dạng examId.')
  }
  if (typeof scope !== 'string') {
    return badRequest('scope phải là chuỗi.')
  }
  if (
    parts !== undefined &&
    parts !== null &&
    (!Array.isArray(parts) || !parts.every((p) => typeof p === 'number' && Number.isInteger(p)))
  ) {
    return badRequest('parts phải là mảng số nguyên.')
  }
  if (
    // Full test: KHÔNG validate selfTimerSeconds — RPC (phase 03) bỏ qua hẳn giá
    // trị này với scope='full' (self_timer_seconds luôn ghi cứng 7200), nên dạng
    // dữ liệu của nó không còn ảnh hưởng gì tới INSERT.
    scope !== 'full' &&
    selfTimerSeconds !== undefined &&
    selfTimerSeconds !== null &&
    (typeof selfTimerSeconds !== 'number' ||
      !Number.isInteger(selfTimerSeconds) ||
      selfTimerSeconds < 60 ||
      selfTimerSeconds > 10800)
  ) {
    // Khoảng 60..10800 khớp CHECK của `practice_attempts.self_timer_seconds` — vi
    // phạm CHECK ở INSERT sẽ ra lỗi Postgres thô (23514), không theo khuôn
    // `TOKEN: mo ta`, nên chặn ở đây trước khi tới DB.
    return badRequest('selfTimerSeconds phải trong khoảng 60..10800 giây.')
  }

  const rpcParts = parts === undefined || parts === null ? null : (parts as number[])
  const rpcSelfTimer = selfTimerSeconds === undefined ? null : (selfTimerSeconds as number | null)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  const { data: attemptId, error: rpcError } = await admin.rpc('practice_start_attempt', {
    p_student_id: identity.studentId,
    p_exam_id: examId,
    p_scope: scope,
    p_parts: rpcParts,
    p_self_timer: rpcSelfTimer,
  })

  if (rpcError) {
    const known = practiceErrorResponse(rpcError.message)
    if (known) return known
    console.error(`practice_start_attempt loi: ${rpcError.code ?? '?'} ${rpcError.message ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (typeof attemptId !== 'string') {
    console.error('practice_start_attempt tra ve payload khong phai uuid')
    return json({ error: 'server_error' }, 500)
  }

  // Đọc lại `started_at`/`self_timer_seconds` THẬT từ DB thay vì tin đồng hồ/tham
  // số EF vừa gửi: `started_at` là mốc bất biến (phase 03) HS mở lần đầu, không
  // lệch vài trăm ms với đồng hồ JS; `self_timer_seconds` với scope='full' bị RPC
  // GHI ĐÈ thành 7200 (bỏ qua `selfTimerSeconds` client gửi) — đọc lại DB là nguồn
  // sự thật DUY NHẤT cho cả hai scope, không phải suy từ input.
  const { data: attemptRow, error: readError } = await admin
    .from('practice_attempts')
    .select('started_at, self_timer_seconds')
    .eq('id', attemptId)
    .single()
  if (readError || !attemptRow) {
    console.error(`practice-start: doc lai started_at loi ${readError?.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  try {
    const examData = await fetchExamForClient(admin, examId)
    // Tên khác `parts` (đã dùng cho input thô từ body) để khỏi che khuất — đây là
    // danh sách RÚT GỌN dùng để lọc payload trả về, không phải input gốc.
    const filterParts = scope === 'full' ? ALL_PARTS : (rpcParts as number[])
    const visible = filterToParts(examData, filterParts)

    // audioSegments chỉ chứa group ĐÃ LỌC — khác `session-payload.ts` (nó gửi cả
    // timeline ở mọi phase để preload trước khi đồng hồ chạy). Luyện tập không có
    // đồng hồ server nên không có lý do gửi audio của part không luyện.
    const listeningGroups = visible.groups
      .filter((g) => g.audio_url !== null && g.audio_duration_seconds !== null)
      .sort((a, b) => a.part - b.part || a.order_index - b.order_index)

    const mediaPaths = [
      ...visible.groups.map((g) => g.image_url),
      ...listeningGroups.map((g) => g.audio_url),
    ].filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    const groups = visible.groups.map(({ image_url, audio_url: _audio, ...rest }) => ({
      ...rest,
      image_path: image_url !== null ? signed.get(image_url) ?? null : null,
    }))

    const audioSegments = listeningGroups.map((g) => ({
      groupId: g.id,
      part: g.part,
      orderIndex: g.order_index,
      path: signed.get(g.audio_url as string) ?? '',
      durationSeconds: g.audio_duration_seconds as number,
    }))

    const payload = {
      practiceAttemptId: attemptId,
      exam: examData.exam,
      groups,
      questions: visible.questions,
      audioSegments,
      // `timeLimitSeconds` (phase 03) thay hẳn `selfTimerSeconds` cũ — đọc THẲNG từ
      // DB nên đúng cho cả hai scope: 7200 khi full (RPC ghi cứng), giá trị HS chọn
      // (hoặc null = không giới hạn) khi part.
      timeLimitSeconds: attemptRow.self_timer_seconds ?? null,
      startedAt: attemptRow.started_at,
      // Đồng hồ SERVER — client neo đồng hồ full test vào số này, không vào giờ máy
      // HS (CLAUDE.md §6: F5 giữa bài không được thêm 120 phút mới).
      elapsedSeconds: Math.max(0, Math.floor((Date.now() - Date.parse(attemptRow.started_at)) / 1000)),
    }

    // Lưới an toàn cuối. Ném ra ngoài để caller trả 500 — thà lỗi còn hơn lộ đáp án.
    assertNoSecretsInPayload(payload)
    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
