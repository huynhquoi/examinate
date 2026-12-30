import {
  REVIEW_GROUP_COLUMNS,
  REVIEW_QUESTION_COLUMNS,
  type ReviewGroup,
  type ReviewQuestion,
} from '../_shared/exam-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { requireRole } from '../_shared/require-role.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const MODES = ['all', 'first', 'latest']
const PERMISSION_DENIED = '42501'

const DENIED = () =>
  json({ error: 'forbidden', message: 'Lớp này không phải lớp của bạn, hoặc lớp chưa làm câu này.' }, 403)

function serverError(step: string, code: string | undefined) {
  console.error(`class-question-detail: ${step} loi ${code ?? '?'}`)
  return json({ error: 'server_error' }, 500)
}

const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID_RE.test(value)

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const gate = await requireRole(req, ['admin', 'teacher'])
  if (!gate.ok) return gate.response
  const { admin, asUser } = gate

  let body: { classId?: unknown; examId?: unknown; questionNo?: unknown; since?: unknown; mode?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { classId, examId, questionNo, since = null, mode = 'all' } = body
  if (
    !isUuid(classId) || !isUuid(examId) ||
    !Number.isInteger(questionNo) || (questionNo as number) < 1 || (questionNo as number) > 200 ||
    !(since === null || (typeof since === 'string' && !Number.isNaN(Date.parse(since)))) ||
    !MODES.includes(mode as string)
  ) {
    return json({ error: 'bad_request', message: 'Thiếu lớp, đề hoặc câu hợp lệ.' }, 400)
  }

  const args = {
    p_class_id: classId,
    p_exam_id: examId,
    p_question_no: questionNo,
    p_since: since === null ? null : new Date(since as string).toISOString(),
    p_mode: mode,
  }

  // A row here proves both gates: the caller manages the class, and a student of that class was given this question.
  const choices = await asUser.rpc('practice_question_choices', args)
  if (choices.error?.code === PERMISSION_DENIED) return DENIED()
  if (choices.error) return serverError('practice_question_choices', choices.error.code)
  const distribution = choices.data?.[0]
  if (!distribution) return DENIED()

  const [wrong, target] = await Promise.all([
    asUser.rpc('class_question_wrong_students', args),
    admin.from('questions').select('group_id').eq('exam_id', examId).eq('question_no', questionNo).maybeSingle(),
  ])
  if (wrong.error?.code === PERMISSION_DENIED) return DENIED()
  if (wrong.error) return serverError('class_question_wrong_students', wrong.error.code)
  if (target.error) return serverError('doc questions', target.error.code)
  if (!target.data) return DENIED()

  const groupId = target.data.group_id
  const [groupRes, questionsRes] = await Promise.all([
    admin.from('question_groups').select(REVIEW_GROUP_COLUMNS).eq('id', groupId).single(),
    admin.from('questions').select(REVIEW_QUESTION_COLUMNS).eq('group_id', groupId).order('question_no'),
  ])
  if (groupRes.error) return serverError('doc question_groups', groupRes.error.code)
  if (questionsRes.error) return serverError('doc questions theo nhom', questionsRes.error.code)

  const { audio_url, image_url, ...group } = groupRes.data as unknown as ReviewGroup
  const signed = await signMediaPaths([audio_url, image_url].filter((p): p is string => p !== null))

  return json({
    group: {
      ...group,
      audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
    },
    questions: questionsRes.data as unknown as ReviewQuestion[],
    choices: distribution,
    wrongStudents: wrong.data ?? [],
  })
})
