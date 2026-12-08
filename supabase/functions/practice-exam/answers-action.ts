import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { json, UUID_RE } from '../_shared/http.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const examUnavailable = () =>
  json({ error: 'exam_unavailable', message: 'Không tìm thấy đề, hoặc đề không còn mở.' }, 404)

export async function handleAnswers(admin: SupabaseClient, examId: unknown): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  // Disabled exams must not expose answers.
  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-exam/answers: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return examUnavailable()

  try {
    const review = await fetchExamForReview(admin, examId)

    const mediaPaths = review.groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null)
    const signed = await signMediaPaths(admin, mediaPaths)

    // Do not call assertNoSecretsInPayload: this payload intentionally contains answers and transcript.
    return json({
      groups: review.groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      })),
      questions: review.questions,
    })
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
