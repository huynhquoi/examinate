import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { badRequest, type Body, type ExamRef, parseParts } from './study-input.ts'

type ProgressRow = { part: number; done: number; total: number }

async function readProgress(
  admin: SupabaseClient,
  studentId: string,
  examId: string,
): Promise<{ parts: ProgressRow[] } | Response> {
  const { data, error } = await admin.rpc('study_progress', { p_student_id: studentId, p_exam_id: examId })
  if (error) {
    console.error(`practice-study/progress: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  return { parts: ((data ?? []) as ProgressRow[]).map((r) => ({ part: r.part, done: r.done, total: r.total })) }
}

export async function handleProgress(admin: SupabaseClient, studentId: string, examId: string): Promise<Response> {
  const result = await readProgress(admin, studentId, examId)
  return result instanceof Response ? result : json(result)
}

export async function handleReset(
  admin: SupabaseClient,
  studentId: string,
  exam: ExamRef,
  body: Body,
): Promise<Response> {
  const parts = parseParts(body.parts)
  if (!parts) return badRequest('parts phải là mảng số nguyên 1..7.')

  const { data, error } = await admin.rpc('study_reset_parts', {
    p_student_id: studentId,
    p_exam_id: exam.id,
    p_parts: parts,
  })
  if (error) {
    const known = practiceErrorResponse(error.message)
    if (known) return known
    console.error(`practice-study/reset: rpc loi ${error.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  const result = await readProgress(admin, studentId, exam.id)
  return result instanceof Response ? result : json({ deleted: Number(data ?? 0), ...result })
}
