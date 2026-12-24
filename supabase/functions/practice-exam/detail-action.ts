import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'

const examUnavailable = () =>
  json({ error: 'exam_unavailable', message: 'Không tìm thấy đề, hoặc đề không còn mở.' }, 404)

type ExamRow = { id: string; title: string }
type GroupRow = { part: number; audio_url: string | null }
type NeighborRow = {
  prev_id: string | null
  prev_title: string | null
  next_id: string | null
  next_title: string | null
}
type TagRow = { id: string; name: string }

export async function handleDetail(admin: SupabaseClient, examId: unknown): Promise<Response> {
  if (typeof examId !== 'string' || !UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'examId không hợp lệ.' }, 400)
  }

  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id, title')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-exam/detail: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return examUnavailable()

  const [groupsRes, examTagsRes, countRes, neighborsRes] = await Promise.all([
    admin.from('question_groups').select('part, audio_url').eq('exam_id', examId),
    admin.from('exam_tags').select('tag_id').eq('exam_id', examId),
    admin.from('questions').select('id', { count: 'exact', head: true }).eq('exam_id', examId),
    admin.rpc('practice_exam_neighbors', { p_exam_id: examId }),
  ])

  for (const [what, res] of [
    ['question_groups', groupsRes],
    ['exam_tags', examTagsRes],
    ['questions count', countRes],
  ] as const) {
    if (res.error) {
      console.error(`practice-exam/detail: doc ${what} loi ${res.error.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
  }

  const groups = (groupsRes.data ?? []) as GroupRow[]
  const parts = [...new Set(groups.map((g) => g.part))].sort((a, b) => a - b)
  const hasListening = groups.some((g) => g.audio_url !== null)

  const tagIds = (examTagsRes.data ?? []).map((r) => (r as { tag_id: string }).tag_id)
  let tags: TagRow[] = []
  if (tagIds.length > 0) {
    const { data: tagRows, error: tagError } = await admin
      .from('tags')
      .select('id, name')
      .in('id', tagIds)
    if (tagError) {
      console.error(`practice-exam/detail: doc tags loi ${tagError.code ?? '?'}`)
      return json({ error: 'server_error' }, 500)
    }
    tags = ((tagRows ?? []) as TagRow[]).sort((a, b) => a.name.localeCompare(b.name))
  }

  // Neighbors are decoration: a failed RPC must not take the whole page down.
  if (neighborsRes.error) console.error(`practice-exam/detail: doc neighbors loi ${neighborsRes.error.code ?? '?'}`)
  const nb = neighborsRes.error ? undefined : ((neighborsRes.data ?? []) as NeighborRow[])[0]
  const neighbors = {
    prev: nb?.prev_id ? { id: nb.prev_id, title: nb.prev_title ?? '' } : null,
    next: nb?.next_id ? { id: nb.next_id, title: nb.next_title ?? '' } : null,
  }

  const exam = examRow as ExamRow
  return json({
    exam: {
      id: exam.id,
      title: exam.title,
      tags,
      parts,
      hasListening,
      questionCount: countRes.count ?? 0,
    },
    neighbors,
  })
}
