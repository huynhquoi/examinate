/**
 * `dictation-history` — lịch sử luyện nghe điền từ của MỘT học sinh, gác bằng
 * `identityToken`. Hai action, cùng khuôn `practice-history` (phase 04).
 *
 * `studentId` LUÔN lấy từ `resolveIdentity(identityToken)`, KHÔNG BAO GIỜ từ body
 * — điều kiện duy nhất chặn em A xem được lịch sử/lượt của em B.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (CLAUDE.md §4).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { handleDetail } from './detail-action.ts'
import { handleList } from './list-action.ts'

const ACTIONS = ['list', 'detail'] as const
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { identityToken?: unknown; action?: unknown; page?: unknown; attemptId?: unknown }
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

  const identity = await resolveIdentity(admin, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  const action = body.action as Action
  if (!ACTIONS.includes(action)) {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${String(body.action)}` }, 400)
  }

  if (action === 'list') return handleList(admin, identity.studentId, body.page)
  return handleDetail(admin, identity.studentId, body.attemptId)
})
