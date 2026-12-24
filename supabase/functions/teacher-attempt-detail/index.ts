import { buildDictationReviewPayload, type DictationAttemptRow } from '../_shared/dictation-review-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { buildPracticeReviewPayload, PracticeReviewDenied } from '../_shared/practice-review-payload.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'
import { requireRole } from '../_shared/require-role.ts'

const KINDS = ['practice', 'dictation'] as const
type Kind = (typeof KINDS)[number]

const DENIED = () =>
  json(
    { error: 'forbidden', message: 'Lượt này không tồn tại hoặc không thuộc học sinh của bạn.' },
    403,
  )

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const gate = await requireRole(req, ['admin'])
  if (!gate.ok) return gate.response
  const { admin, userId: teacherId } = gate

  let body: { kind?: unknown; attemptId?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const kind = body.kind as Kind
  const attemptId = body.attemptId
  if (!KINDS.includes(kind) || typeof attemptId !== 'string' || !UUID_RE.test(attemptId)) {
    return json({ error: 'bad_request', message: 'Thiếu kind hoặc attemptId hợp lệ.' }, 400)
  }

  const table: 'practice_attempts' | 'dictation_attempts' =
    kind === 'practice' ? 'practice_attempts' : 'dictation_attempts'

  const { data: row, error: rowError } = await admin
    .from(table)
    .select('student_id')
    .eq('id', attemptId)
    .maybeSingle()
  if (rowError) {
    console.error(`teacher-attempt-detail: doc ${table} loi ${rowError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!row) return DENIED()

  const { data: student, error: studentError } = await admin
    .from('students')
    .select('id')
    .eq('id', row.student_id)
    // Teachers may only open attempts of students they created.
    .eq('created_by', teacherId)
    .maybeSingle()
  if (studentError) {
    console.error(`teacher-attempt-detail: doc students loi ${studentError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!student) return DENIED()

  if (kind === 'practice') {
    try {
      const payload = await buildPracticeReviewPayload(admin, row.student_id, attemptId)
      return json(payload)
    } catch (err) {
      if (err instanceof PracticeReviewDenied) return DENIED()
      console.error(err instanceof Error ? err.message : String(err))
      return json({ error: 'server_error' }, 500)
    }
  }

  const { data, error: dRowError } = await admin
    .from('dictation_attempts')
    .select(
      'id, student_id, exam_id, group_id, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at',
    )
    .eq('id', attemptId)
    .maybeSingle()
  if (dRowError) {
    console.error(`teacher-attempt-detail: doc dictation_attempts loi ${dRowError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  const dRow = data as (DictationAttemptRow & { exam_id: string; group_id: string }) | null
  if (!dRow) return DENIED()

  const [examRes, groupRes] = await Promise.all([
    admin.from('exams').select('title').eq('id', dRow.exam_id).maybeSingle(),
    admin.from('question_groups').select('audio_url, image_url').eq('id', dRow.group_id).maybeSingle(),
  ])
  if (examRes.error || groupRes.error) {
    console.error('teacher-attempt-detail: doc exams/question_groups loi')
    return json({ error: 'server_error' }, 500)
  }

  const audioUrl = groupRes.data?.audio_url ?? null
  const imageUrl = groupRes.data?.image_url ?? null
  const signed = await signMediaPaths([audioUrl, imageUrl].filter((p): p is string => p !== null))

  return json({
    ...buildDictationReviewPayload(dRow),
    examTitle: examRes.data?.title ?? '',
    audioPath: audioUrl !== null ? (signed.get(audioUrl) ?? null) : null,
    imagePath: imageUrl !== null ? (signed.get(imageUrl) ?? null) : null,
  })
})
