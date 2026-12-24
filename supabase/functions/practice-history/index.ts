import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { handleDetail } from './detail-action.ts'
import { handleList } from './list-action.ts'
import { handlePartStats } from './part-stats-action.ts'

const ACTIONS = ['list', 'detail', 'part-stats'] as const
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    action?: unknown
    examId?: unknown
    practiceAttemptId?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, req, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  const action = body.action as Action
  if (!ACTIONS.includes(action)) {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${String(body.action)}` }, 400)
  }

  if (action === 'list') return handleList(admin, identity.studentId, body.examId)
  if (action === 'part-stats') return handlePartStats(admin, identity.studentId, body.examId)
  return handleDetail(admin, identity.studentId, body.practiceAttemptId)
})
