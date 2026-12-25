import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { supabase } from '@/lib/supabase-client'

const FUNCTIONS_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

export class IdentityExpiredError extends Error {}

export class SessionUnavailableError extends Error {}

// supabase-js repeats a failed refresh from its cache for 60 s, even once the network is back.
const REFRESH_FAILED =
  'Mất kết nối nên chưa gửi được. Bài vẫn còn trên màn hình: khi có mạng, đợi khoảng một phút rồi gửi lại.'

export const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

export async function callFunction(
  name: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  // Ask for the token on every call: it lives 1 hour while a full test runs 2 hours.
  const { data, error } = await supabase.auth.getSession()
  if (data.session === null) {
    // Offline while refreshing: the session is still good, so callers may retry.
    if (isAuthRetryableFetchError(error)) throw new SessionUnavailableError(REFRESH_FAILED)
    throw new IdentityExpiredError('Phiên đăng nhập đã hết hạn.')
  }
  return fetch(`${FUNCTIONS_BASE}/${withFunctionRegion(name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(body),
    signal,
  })
}
