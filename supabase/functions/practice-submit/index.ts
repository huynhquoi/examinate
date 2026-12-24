import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { buildPracticeReviewPayload, PracticeReviewDenied } from '../_shared/practice-review-payload.ts'

const MAX_ANSWERS = 210

function sanitizeAnswers(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(input)) {
    if (!UUID_RE.test(key)) continue
    out[key] = typeof value === 'string' ? value : String(value)
  }
  return out
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    practiceAttemptId?: unknown
    answers?: unknown
    durationSeconds?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, practiceAttemptId, answers, durationSeconds } = body

  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
    return json({ error: 'bad_request', message: 'answers phải là object { questionId: "A" }.' }, 400)
  }
  if (Object.keys(answers).length > MAX_ANSWERS) {
    return json({ error: 'bad_request', message: `answers tối đa ${MAX_ANSWERS} câu.` }, 400)
  }

  if (
    durationSeconds !== undefined &&
    durationSeconds !== null &&
    typeof durationSeconds !== 'number'
  ) {
    return json({ error: 'bad_request', message: 'durationSeconds phải là số.' }, 400)
  }
  const rpcDuration =
    typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)
      ? Math.trunc(durationSeconds)
      : null

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, req, identityToken)
  if (!identity.ok) return rejectIdentity()

  if (typeof practiceAttemptId !== 'string' || !UUID_RE.test(practiceAttemptId)) {
    return rejectIdentity()
  }

  const { data: attemptRow, error: attemptError } = await admin
    .from('practice_attempts')
    .select('exam_id, student_id, scope, parts')
    .eq('id', practiceAttemptId)
    .maybeSingle()

  if (attemptError) {
    console.error(`practice-submit: doc practice_attempts loi ${attemptError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  // Attempt must belong to the token's student; never trust a student id from the body.
  if (!attemptRow || attemptRow.student_id !== identity.studentId) return rejectIdentity()

  const cleanAnswers = sanitizeAnswers(answers as Record<string, unknown>)
  // Grading and the score lookup happen in SQL; the client duration is clamped there and never scored.
  const { error: rpcError } = await admin.rpc('grade_practice_attempt', {
    p_attempt_id: practiceAttemptId,
    p_answers: cleanAnswers,
    p_duration_seconds: rpcDuration,
  })

  if (rpcError) {
    const known = practiceErrorResponse(rpcError.message)
    if (known) return known
    console.error(`grade_practice_attempt loi: ${rpcError.code ?? '?'} ${rpcError.message ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  try {
    const payload = await buildPracticeReviewPayload(admin, identity.studentId, practiceAttemptId)
    return json(payload)
  } catch (err) {
    if (err instanceof PracticeReviewDenied) return rejectIdentity()
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
