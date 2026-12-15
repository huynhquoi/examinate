// No imports on purpose: shared by Edge Functions (Deno) and scripts (Node), each passing its own aws4fetch client.
export type S3Signer = {
  sign(input: Request, init?: { aws?: { signQuery?: boolean; allHeaders?: boolean } }): Promise<Request>
  fetch(input: string, init?: RequestInit): Promise<Response>
}

export type S3Target = {
  client: S3Signer
  // Browser-facing endpoint for presigned URLs; internalEndpoint is what this process itself can reach.
  endpoint: string
  internalEndpoint: string
  bucket: string
}

const DELETE_CONCURRENCY = 10

// SigV4 wants strict RFC 3986; encodeURIComponent leaves !'()* raw, so a key like "anh (1).png" fails the signature.
const encodeSegment = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export function objectUrl(base: string, bucket: string, key: string): string {
  return `${base}/${bucket}/${key.split('/').map(encodeSegment).join('/')}`
}

export async function presign(
  t: S3Target,
  method: 'GET' | 'PUT',
  key: string,
  ttlSeconds: number,
  contentType?: string,
): Promise<string> {
  const url = new URL(objectUrl(t.endpoint, t.bucket, key))
  url.searchParams.set('X-Amz-Expires', String(ttlSeconds))
  const headers = contentType ? { 'content-type': contentType } : undefined
  // aws4fetch skips content-type unless allHeaders is set; without it the PUT URL accepts any file type.
  const signed = await t.client.sign(new Request(url, { method, headers }), {
    aws: { signQuery: true, allHeaders: true },
  })
  return signed.url
}

export type DeleteFailure = { key: string; reason: string }

// S3 DELETE is idempotent: a key that is already gone counts as deleted.
export async function deleteKeys(t: S3Target, keys: string[]): Promise<{ failed: DeleteFailure[] }> {
  const unique = [...new Set(keys)]
  const failed: DeleteFailure[] = []
  for (let i = 0; i < unique.length; i += DELETE_CONCURRENCY) {
    await Promise.all(
      unique.slice(i, i + DELETE_CONCURRENCY).map(async (key) => {
        try {
          const res = await t.client.fetch(objectUrl(t.internalEndpoint, t.bucket, key), { method: 'DELETE' })
          await res.body?.cancel()
          if (!res.ok && res.status !== 404) failed.push({ key, reason: `HTTP ${res.status}` })
        } catch (e) {
          failed.push({ key, reason: e instanceof Error ? e.message : String(e) })
        }
      }),
    )
  }
  return { failed }
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
// One pass so "&amp;#39;" stays "&#39;"; numeric refs cover servers that escape ' as &#39; (Go-style encoders).
const decodeXml = (s: string) =>
  s.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d+)|#x([0-9a-fA-F]+));/g, (_, name?: string, dec?: string, hex?: string) =>
    name ? XML_ENTITIES[name] : String.fromCodePoint(dec ? Number(dec) : Number.parseInt(hex as string, 16)))

export async function listKeys(t: S3Target, prefix: string): Promise<string[]> {
  const keys: string[] = []
  let token: string | null = null
  do {
    const url = new URL(`${t.internalEndpoint}/${t.bucket}`)
    url.searchParams.set('list-type', '2')
    url.searchParams.set('prefix', prefix)
    if (token) url.searchParams.set('continuation-token', token)
    const res = await t.client.fetch(url.toString())
    const xml = await res.text()
    if (!res.ok) throw new Error(`Liệt kê media thất bại (HTTP ${res.status}) cho prefix "${prefix}"`)
    for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(decodeXml(m[1]))
    const next = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1]
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml)
    if (truncated && !next) throw new Error(`Danh sách media bị cắt nhưng thiếu continuation token (prefix "${prefix}")`)
    token = truncated && next ? decodeXml(next) : null
  } while (token)
  return keys
}
