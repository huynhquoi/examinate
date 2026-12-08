import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import {
  buildPracticeReviewPayload,
  PracticeReviewDenied,
} from '../_shared/practice-review-payload.ts'

export async function handleDetail(
  admin: SupabaseClient,
  studentId: string,
  practiceAttemptId: unknown,
): Promise<Response> {
  if (typeof practiceAttemptId !== 'string' || !UUID_RE.test(practiceAttemptId)) {
    return rejectIdentity()
  }

  try {
    const payload = await buildPracticeReviewPayload(admin, studentId, practiceAttemptId)
    return json(payload)
  } catch (err) {
    // Not-found, foreign and unsubmitted attempts all map to the same generic 403.
    if (err instanceof PracticeReviewDenied) return rejectIdentity()
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
