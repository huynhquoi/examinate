import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { resolveIdentity } from '../_shared/practice-identity.ts'
import { handleBookFile } from './book-file-action.ts'
import { handleBookLearn } from './book-learn-action.ts'
import { handleBookList, handleBookNew, handleBookWords } from './book-read-action.ts'
import { handleCreate } from './create-action.ts'
import { handleDeckList } from './deck-list-action.ts'
import { handleDeckCreate, handleDeckDelete, handleDeckRename } from './deck-write-actions.ts'
import { handleDelete } from './delete-action.ts'
import { handleDue } from './due-action.ts'
import { handleExport } from './export-action.ts'
import { handleExamCounts } from './exam-counts-action.ts'
import { handleList } from './list-action.ts'
import { handleReview } from './review-action.ts'
import { handleStats } from './stats-action.ts'
import { handleUpdate } from './update-action.ts'

type Body = Record<string, unknown>
type Handler = (admin: SupabaseClient, studentId: string, body: Body) => Promise<Response>

const HANDLERS: Record<string, Handler> = {
  list: handleList,
  create: handleCreate,
  update: handleUpdate,
  delete: handleDelete,
  'deck-list': (admin, studentId) => handleDeckList(admin, studentId),
  'deck-create': handleDeckCreate,
  'deck-rename': handleDeckRename,
  'deck-delete': handleDeckDelete,
  due: handleDue,
  review: handleReview,
  'exam-counts': (admin, studentId) => handleExamCounts(admin, studentId),
  stats: (admin, studentId) => handleStats(admin, studentId),
  export: handleExport,
  'book-list': (admin, studentId) => handleBookList(admin, studentId),
  'book-words': handleBookWords,
  'book-new': handleBookNew,
  'book-learn': handleBookLearn,
  'book-file': handleBookFile,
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

  // The notebook is the student's own notes: not gated by is_disabled, studentId only from the token.
  const identity = await resolveIdentity(admin, req)
  if (!identity.ok) return identity.response

  const action = body.action
  const handler = typeof action === 'string' && Object.hasOwn(HANDLERS, action) ? HANDLERS[action] : null
  if (!handler) return json({ error: 'bad_request', message: `action không hợp lệ: ${String(action)}` }, 400)

  try {
    return await handler(admin, identity.studentId, body)
  } catch (err) {
    console.error(`vocab/${action}: loi khong mong doi ${err instanceof Error ? err.name : '?'}`)
    return json({ error: 'server_error' }, 500)
  }
})
