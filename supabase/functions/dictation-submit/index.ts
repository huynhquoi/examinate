/**
 * `dictation-submit` — chấm MỘT lượt luyện nghe điền từ, LƯU snapshot, trả kết quả.
 * Phase 04 (dictation_attempts).
 *
 * KHÔNG có hàng "đang làm": chỉ INSERT lúc nộp — khác `practice_attempts`, luyện
 * nghe không resume (phase-04.md KI4).
 *
 * ─── SERVER TÍNH LẠI BỘ Ô, KHÔNG TIN CLIENT ─────────────────────────────────
 *
 * Client gửi `blankCount` nó NHÌN THẤY lúc mở màn hình. Server tính lại
 * `markedText` bằng `resolveMarkedText` (CÙNG hàm `dictation-start` dùng) rồi so
 * số ô — GV vừa sửa mẫu/transcript giữa lúc học viên đang làm thì hai số lệch
 * nhau → 409 `dictation_changed`, KHÔNG chấm nhầm theo bộ ô cũ.
 *
 * ─── ĐIỀU KIỆN, THIẾU MỘT LÀ HỎNG ────────────────────────────────────────────
 *
 *   1. identityToken hợp lệ                     → không: 403 rejectIdentity
 *   2. examId tồn tại + `is_disabled = false`    → không: 404 exam_unavailable
 *   3. group thuộc examId, Part 1-4, có transcript → không: 404 exam_unavailable
 *   4. bộ ô server tính khớp `blankCount` client gửi → không: 409 dictation_changed
 *
 * `studentId` LUÔN từ `resolveIdentity(identityToken)`, KHÔNG BAO GIỜ từ body
 * (CLAUDE.md §2 NEVER #7).
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalizeAnswer } from '../../../src/lib/dictation/blank-transcript.ts'
import { parseMarkedText } from '../../../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../../../src/lib/dictation/resolve-dictation-cloze.ts'
import { buildDictationReviewPayload } from '../_shared/dictation-review-payload.ts'
import { DICTATION_PARTS } from '../_shared/dictation-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

/** Kẹp kích thước request — endpoint ghi mở cho bất kỳ ai cầm token định danh
 *  (Security Considerations phase-04.md). */
const MAX_ANSWERS = 300
const MAX_ANSWER_LEN = 100
const MAX_DURATION_SECONDS = 10800

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    examId?: unknown
    groupId?: unknown
    answers?: unknown
    blankCount?: unknown
    durationSeconds?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // Định danh TRƯỚC khi đọc/ghi bất cứ gì — cùng thứ tự bắt buộc mọi function khác.
  const identity = await resolveIdentity(admin, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  const { examId, groupId, answers, blankCount, durationSeconds } = body

  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu hoặc sai định dạng examId.' }, 400)
  }
  if (typeof groupId !== 'string' || !UUID_RE.test(groupId)) {
    return json({ error: 'bad_request', message: 'Thiếu hoặc sai định dạng groupId.' }, 400)
  }
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > MAX_ANSWERS) {
    return json(
      { error: 'bad_request', message: `answers phải là mảng 1..${MAX_ANSWERS} phần tử.` },
      400,
    )
  }
  if (!answers.every((a) => typeof a === 'string' && a.length <= MAX_ANSWER_LEN)) {
    return json(
      { error: 'bad_request', message: `Mỗi đáp án tối đa ${MAX_ANSWER_LEN} ký tự.` },
      400,
    )
  }
  if (typeof blankCount !== 'number' || !Number.isInteger(blankCount) || blankCount !== answers.length) {
    return json({ error: 'bad_request', message: 'blankCount phải khớp độ dài answers.' }, 400)
  }
  if (typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds)) {
    return json({ error: 'bad_request', message: 'Thiếu durationSeconds.' }, 400)
  }
  const clampedDuration = Math.max(0, Math.min(Math.round(durationSeconds), MAX_DURATION_SECONDS))

  // ── Điều kiện 2: đề tồn tại + đang hiện ─────────────────────────────────────
  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`dictation-submit: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) {
    return json(
      { error: 'exam_unavailable', message: 'Đề này không mở luyện tập.' },
      404,
    )
  }

  // ── Điều kiện 3: group thuộc đúng đề, Part 1-4, có transcript ───────────────
  const { data: groupRow, error: groupError } = await admin
    .from('question_groups')
    .select('id, part, transcript, dictation_template')
    .eq('id', groupId)
    .eq('exam_id', examId)
    .maybeSingle()
  if (groupError) {
    console.error(`dictation-submit: doc question_groups loi ${groupError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!groupRow || !DICTATION_PARTS.includes(groupRow.part) || groupRow.transcript === null) {
    return json(
      { error: 'exam_unavailable', message: 'Đoạn này không luyện nghe điền từ được.' },
      404,
    )
  }

  // ── Điều kiện 4: bộ ô server tính KHỚP với cái client nhìn thấy lúc mở màn ──
  const { markedText, blankSource } = resolveMarkedText({
    transcript: groupRow.transcript,
    template: groupRow.dictation_template,
    groupId: groupRow.id,
  })
  const blanks = parseMarkedText(markedText).filter(
    (t): t is Extract<typeof t, { kind: 'blank' }> => t.kind === 'blank',
  )

  if (blanks.length !== blankCount) {
    return json(
      {
        error: 'dictation_changed',
        message: 'Đoạn này vừa được giáo viên sửa — mở lại để luyện với bộ từ mới.',
      },
      409,
    )
  }

  const cleanAnswers = answers.map((a) => a)
  const correctCount = blanks.reduce(
    (acc, b, i) => acc + (normalizeAnswer(cleanAnswers[i] ?? '') === normalizeAnswer(b.word) ? 1 : 0),
    0,
  )

  const { data: inserted, error: insertError } = await admin
    .from('dictation_attempts')
    .insert({
      student_id: identity.studentId,
      exam_id: examId,
      group_id: groupId,
      blank_source: blankSource,
      marked_text: markedText,
      answers: cleanAnswers,
      blanks_total: blanks.length,
      correct_count: correctCount,
      duration_seconds: clampedDuration,
    })
    .select('id, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at')
    .single()

  if (insertError || !inserted) {
    console.error(`dictation-submit: ghi dictation_attempts loi ${insertError?.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  return json(buildDictationReviewPayload(inserted))
})
