import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { PRACTICE_ERRORS, practiceErrorResponse } from '../_shared/practice-errors.ts'

const MAX_NAME_LENGTH = 120

const badInput = () => {
  const e = PRACTICE_ERRORS.NAME_NOT_IN_ROSTER
  return json({ error: e.error, message: e.message }, e.status)
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { name?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { name } = body
  if (typeof name !== 'string') return badInput()

  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) return badInput()

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // Exact name match (case and spacing only, diacritics kept) happens in SQL; duplicates are an error.
  const { data, error } = await admin.rpc('practice_identify', { p_name: trimmed })

  if (error) {
    const known = practiceErrorResponse(error.message)
    if (known) return known
    console.error(`practice_identify that bai: ${error.code ?? '?'} ${error.message ?? '?'}`)
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  const out = (data ?? {}) as { token?: unknown; fullName?: unknown }
  if (typeof out.token !== 'string' || typeof out.fullName !== 'string') {
    console.error('practice_identify tra ve payload thieu token/fullName')
    return json({ error: 'server_error', message: 'Lỗi hệ thống. Thử lại sau ít phút.' }, 500)
  }

  return json({ identityToken: out.token, studentName: out.fullName })
})
