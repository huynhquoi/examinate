import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { resolveIdentity } from '../_shared/practice-identity.ts'
import { loadHomeAssignments } from './home-assignments.ts'
import { loadLatestAttempt } from './home-latest.ts'
import { loadShelves } from './home-shelves.ts'
import { loadHomeProgress } from './home-progress.ts'
import { loadHomeStats } from './home-stats.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: Record<string, unknown>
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

  const identity = await resolveIdentity(admin, req)
  if (!identity.ok) return identity.response

  try {
    const [stats, latestAttempt, shelves, progress, assignments] = await Promise.all([
      loadHomeStats(admin, identity.studentId),
      loadLatestAttempt(admin, identity.studentId),
      loadShelves(admin),
      loadHomeProgress(admin, identity.studentId),
      loadHomeAssignments(admin, identity.studentId),
    ])
    return json({ studentName: identity.fullName, stats, latestAttempt, shelves, progress, assignments })
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
