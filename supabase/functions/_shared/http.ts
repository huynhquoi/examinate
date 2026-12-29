export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })

// Single generic message so token probing cannot distinguish failure reasons.
export const rejectToken = () =>
  json({ error: 'invalid_token', message: 'Link không hợp lệ hoặc đã hết hạn.' }, 403)

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function handlePreflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  return null
}

export const serviceUnavailable = () =>
  json({ error: 'unavailable', message: 'Máy chủ đang bận. Thử lại sau ít phút.' }, 503)
