import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { fetchExamForReview } from '../_shared/exam-payload.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'
import { json } from '../_shared/http.ts'

export const fetchTemplateByGroup = (admin: SupabaseClient, examId: string) =>
  admin.from('question_groups').select('id, dictation_template').eq('exam_id', examId)

export async function handleRead(admin: SupabaseClient, examId: string): Promise<Response> {
  const [examRes, review, templateRes] = await Promise.all([
    admin
      .from('exams')
      .select('id, title, is_disabled, duration_listening, duration_reading')
      .eq('id', examId)
      .single(),
    // Teachers read answers and transcripts here; access was already gated by ownership.
    fetchExamForReview(admin, examId),
    fetchTemplateByGroup(admin, examId),
  ])

  if (examRes.error || !examRes.data) {
    return json({ error: 'server_error', message: 'Không đọc được đề.' }, 500)
  }
  if (templateRes.error) {
    return json({ error: 'server_error', message: 'Không đọc được mẫu đục lỗ.' }, 500)
  }
  const templateByGroup = new Map(
    (templateRes.data ?? []).map((g) => [g.id as string, g.dictation_template as string | null]),
  )

  const paths = [
    ...review.groups.map((g) => g.audio_url),
    ...review.groups.map((g) => g.image_url),
  ].filter((p): p is string => typeof p === 'string' && p !== '')

  const signed = await signMediaPaths(paths)

  const byGroup = new Map(review.groups.map((g) => [g.id, g]))
  const questionsOf = new Map<string, typeof review.questions>()
  for (const q of review.questions) {
    if (!byGroup.has(q.group_id)) continue
    const list = questionsOf.get(q.group_id) ?? []
    list.push(q)
    questionsOf.set(q.group_id, list)
  }

  return json({
    exam: examRes.data,
    groups: review.groups.map((g) => ({
      ...g,
      audio_path: g.audio_url ? (signed.get(g.audio_url) ?? null) : null,
      image_path: g.image_url ? (signed.get(g.image_url) ?? null) : null,
      dictation_template: templateByGroup.get(g.id) ?? null,
      questions: questionsOf.get(g.id) ?? [],
    })),
  })
}
