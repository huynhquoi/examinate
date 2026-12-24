import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { handleCheck } from './check-action.ts'
import { handleProgress, handleReset } from './progress-action.ts'
import { handleStart } from './start-action.ts'
import { badRequest, type Body, type ExamRef, isUuid } from './study-input.ts'

type Handler = (admin: SupabaseClient, studentId: string, exam: ExamRef, body: Body) => Promise<Response>

const HANDLERS: Record<string, Handler> = {
  start: handleStart,
  check: handleCheck,
  progress: (admin, studentId, exam) => handleProgress(admin, studentId, exam.id),
  reset: handleReset,
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: Body
  try {
    const parsed = await req.json()
    body = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // studentId comes only from the token, never from the body.
  const identity = await resolveIdentity(admin, req, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  const action = body.action
  const handler = typeof action === 'string' && Object.hasOwn(HANDLERS, action) ? HANDLERS[action] : null
  if (!handler) return badRequest(`action không hợp lệ: ${String(action)}`)

  const examId = body.examId
  if (!isUuid(examId)) return badRequest('Thiếu hoặc sai định dạng examId.')

  // The whole function is new-practice surface: a hidden exam blocks every action, reset included.
  const { data: examRow, error: examError } = await admin
    .from('exams')
    .select('id, title')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) {
    console.error(`practice-study: doc exams loi ${examError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!examRow) return practiceErrorResponse('PRACTICE_CLOSED') ?? json({ error: 'practice_closed' }, 403)

  try {
    return await handler(admin, identity.studentId, examRow as ExamRef, body)
  } catch (err) {
    console.error(`practice-study/${action}: loi khong mong doi ${err instanceof Error ? err.name : '?'}`)
    return json({ error: 'server_error' }, 500)
  }
})
