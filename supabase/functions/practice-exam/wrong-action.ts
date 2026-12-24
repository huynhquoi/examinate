import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const examUnavailable = () =>
  json({ error: 'exam_unavailable', message: 'Không tìm thấy đề, hoặc đề không còn mở.' }, 404)

type WrongRow = { question_id: string; selected: string }

export async function handleWrong(
  admin: SupabaseClient,
  studentId: string,
  examId: unknown,
): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-exam/wrong: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return examUnavailable()

  const { data: wrongData, error: wrongError } = await admin.rpc('student_wrong_questions', {
    p_student_id: studentId,
    p_exam_id: examId,
  })
  if (wrongError) {
    console.error(`practice-exam/wrong: rpc loi ${wrongError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  const selectedById = new Map(((wrongData ?? []) as WrongRow[]).map((r) => [r.question_id, r.selected]))
  if (selectedById.size === 0) return json({ groups: [], questions: [] })

  try {
    const review = await fetchExamForReview(admin, examId)
    const questions = review.questions.filter((q) => selectedById.has(q.id))
    const groupIds = new Set(questions.map((q) => q.group_id))
    const groups = review.groups.filter((g) => groupIds.has(g.id))

    const mediaPaths = groups.flatMap((g) => [g.image_url, g.audio_url]).filter((u): u is string => u !== null)
    const signed = await signMediaPaths(mediaPaths)

    // Do not call assertNoSecretsInPayload: this payload intentionally contains answers and transcript.
    return json({
      groups: groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      })),
      questions: questions.map((q) => ({ ...q, selected: selectedById.get(q.id) ?? null, isCorrect: false })),
    })
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
