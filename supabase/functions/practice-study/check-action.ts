import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { badRequest, type Body, type ExamRef, isUuid, parseAnswers, parseElapsed } from './study-input.ts'

export async function handleCheck(
  admin: SupabaseClient,
  studentId: string,
  exam: ExamRef,
  body: Body,
): Promise<Response> {
  const { sessionId, groupId } = body
  if (!isUuid(sessionId)) return badRequest('sessionId không hợp lệ.')
  if (!isUuid(groupId)) return badRequest('groupId không hợp lệ.')
  const answers = parseAnswers(body.answers)
  if (!answers) return badRequest('answers phải là object {questionId: A-D}, tối đa 10 câu.')
  const elapsed = parseElapsed(body.elapsedSeconds)
  if (elapsed === 'invalid') return badRequest('elapsedSeconds phải là số.')

  // Ownership checked here so a foreign or cross-exam session gets the same 403 as a bad token.
  const { data: session, error: sessionError } = await admin
    .from('study_sessions')
    .select('student_id, exam_id')
    .eq('id', sessionId)
    .maybeSingle()
  if (sessionError) {
    console.error(`practice-study/check: doc study_sessions loi ${sessionError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!session || session.student_id !== studentId || session.exam_id !== exam.id) return rejectIdentity()

  const { data, error } = await admin.rpc('study_check_group', {
    p_student_id: studentId,
    p_session_id: sessionId,
    p_group_id: groupId,
    p_answers: answers,
    p_seconds: elapsed,
  })
  if (error) {
    const known = practiceErrorResponse(error.message)
    if (known) return known
    console.error(`practice-study/check: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  // Do not call assertNoSecretsInPayload: this payload intentionally carries the checked group's answers and transcript.
  return json(data)
}
