/**
 * Vỏ HTTP dùng chung cho mọi Edge Function của học sinh.
 *
 * Tách ra ở phase 06 vì đây là function THỨ BA copy cùng một khối CORS/json/
 * rejectToken/UUID_RE. Hai bản còn chấp nhận được; ba bản là lúc một chỉnh sửa
 * liên quan bảo mật (đổi origin, đổi thông điệp từ chối) sẽ sót một chỗ.
 */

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

/**
 * MỘT thông điệp duy nhất cho mọi trường hợp token không dùng được.
 *
 * Không phân biệt "không tồn tại" với "hết hạn" với "đề chưa publish" — phân biệt
 * là cho người dò token biết họ đang dò đúng hướng.
 */
export const rejectToken = () =>
  json({ error: 'invalid_token', message: 'Link không hợp lệ hoặc đã hết hạn.' }, 403)

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `OPTIONS` preflight + chặn method sai. `null` = cứ đi tiếp. */
export function handlePreflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  return null
}
