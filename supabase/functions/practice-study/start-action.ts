import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { assertNoSecretsInPayload } from '../_shared/assert-no-secrets.ts'
import { fetchExamForClient } from '../_shared/exam-payload.ts'
import { filterToParts } from '../_shared/exam-sections.ts'
import { json } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'
import { badRequest, type Body, type ExamRef, parseParts } from './study-input.ts'

type StartRow = { session_id: string | null; total: number; done: number; all_done: boolean }

export async function handleStart(
  admin: SupabaseClient,
  studentId: string,
  examRef: ExamRef,
  body: Body,
): Promise<Response> {
  const parts = parseParts(body.parts)
  if (!parts) return badRequest('parts phải là mảng số nguyên 1..7.')

  const { data, error } = await admin.rpc('study_start_session', {
    p_student_id: studentId,
    p_exam_id: examRef.id,
    p_parts: parts,
  })
  if (error) {
    const known = practiceErrorResponse(error.message)
    if (known) return known
    console.error(`practice-study/start: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  const row = ((data ?? []) as StartRow[])[0]
  if (!row) {
    console.error('practice-study/start: rpc khong tra hang')
    return json({ error: 'server_error' }, 500)
  }

  try {
    const exam = { id: examRef.id, title: examRef.title }
    if (row.all_done || !row.session_id) {
      return json({ session: null, allDone: true, exam, groups: [], questions: [] })
    }
    const examData = await fetchExamForClient(admin, examRef.id)

    const { data: answered, error: answeredError } = await admin
      .from('study_answers')
      .select('question_id, questions!inner(exam_id)')
      .eq('student_id', studentId)
      .eq('questions.exam_id', examRef.id)
    if (answeredError) throw new Error(`doc study_answers loi ${answeredError.code ?? '?'}`)
    const doneIds = new Set((answered ?? []).map((a) => a.question_id as string))

    // Only groups that still have an unanswered question; their questions are all sent.
    const visible = filterToParts(examData, parts)
    const remainingGroupIds = new Set(
      visible.questions.filter((q) => !doneIds.has(q.id)).map((q) => q.group_id),
    )
    const groups = visible.groups.filter((g) => remainingGroupIds.has(g.id))
    const questions = visible.questions.filter((q) => remainingGroupIds.has(q.group_id))

    const mediaPaths = groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null)
    // Sign the remaining groups' media in a single call (3h TTL).
    const signed = await signMediaPaths(mediaPaths)

    const payload = {
      session: {
        id: row.session_id,
        parts: [...new Set(parts)].sort((a, b) => a - b),
        totalCount: row.total,
        doneCount: row.done,
      },
      allDone: false,
      exam,
      groups: groups.map(({ image_url, audio_url, ...rest }) => ({
        ...rest,
        image_path: image_url !== null ? (signed.get(image_url) ?? null) : null,
        audio_path: audio_url !== null ? (signed.get(audio_url) ?? null) : null,
      })),
      questions,
    }

    // Safety net: the start payload must never carry answers, explanations or transcripts.
    assertNoSecretsInPayload(payload)
    return json(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
