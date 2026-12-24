import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalizeAnswer } from '../../../src/lib/dictation/blank-transcript.ts'
import { parseMarkedText } from '../../../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../../../src/lib/dictation/resolve-dictation-cloze.ts'
import { buildDictationReviewPayload } from '../_shared/dictation-review-payload.ts'
import { DICTATION_PARTS } from '../_shared/dictation-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'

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

  const identity = await resolveIdentity(admin, req, body.identityToken)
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
  // Client-reported duration is display-only; clamp it to reject garbage.
  const clampedDuration = Math.max(0, Math.min(Math.round(durationSeconds), MAX_DURATION_SECONDS))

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

  const { markedText, blankSource } = resolveMarkedText({
    transcript: groupRow.transcript,
    template: groupRow.dictation_template,
    groupId: groupRow.id,
  })
  const blanks = parseMarkedText(markedText).filter(
    (t): t is Extract<typeof t, { kind: 'blank' }> => t.kind === 'blank',
  )

  // Teacher edited the template since the client loaded it; refuse to grade against a different blank set.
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
      // Snapshot the marked text so later template edits do not rewrite history.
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
