import { AwsClient } from 'npm:aws4fetch@1.0.20'

const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60
const DELETE_CONCURRENCY = 10

type MediaStorageConfig = {
  client: AwsClient
  endpoint: string
  internalEndpoint: string
  bucket: string
}

let cached: MediaStorageConfig | null = null

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim()
  if (!value) throw new Error(`Thiếu biến môi trường ${name} cho media storage (S3).`)
  return value
}

function config(): MediaStorageConfig {
  if (cached) return cached
  const endpoint = requireEnv('MEDIA_S3_ENDPOINT').replace(/\/+$/, '')
  cached = {
    client: new AwsClient({
      accessKeyId: requireEnv('MEDIA_S3_ACCESS_KEY_ID'),
      secretAccessKey: requireEnv('MEDIA_S3_SECRET_ACCESS_KEY'),
      region: requireEnv('MEDIA_S3_REGION'),
      service: 's3',
    }),
    endpoint,
    // SigV4 signs the Host, and inside local Docker the browser-facing 127.0.0.1 endpoint is the container itself.
    internalEndpoint: (Deno.env.get('MEDIA_S3_INTERNAL_ENDPOINT')?.trim() || endpoint).replace(/\/+$/, ''),
    bucket: requireEnv('MEDIA_S3_BUCKET'),
  }
  return cached
}

function objectUrl(base: string, bucket: string, key: string): string {
  return `${base}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`
}

async function presign(
  method: 'GET' | 'PUT',
  key: string,
  ttlSeconds: number,
  contentType?: string,
): Promise<string> {
  const { client, endpoint, bucket } = config()
  const url = new URL(objectUrl(endpoint, bucket, key))
  url.searchParams.set('X-Amz-Expires', String(ttlSeconds))
  const headers = contentType ? { 'content-type': contentType } : undefined
  // aws4fetch skips content-type unless allHeaders is set; without it the PUT URL accepts any file type.
  const signed = await client.sign(new Request(url, { method, headers }), {
    aws: { signQuery: true, allHeaders: true },
  })
  return signed.url
}

export async function presignGet(keys: string[], ttlSeconds: number): Promise<Map<string, string>> {
  const unique = [...new Set(keys)]
  const urls = await Promise.all(unique.map((key) => presign('GET', key, ttlSeconds)))
  return new Map(unique.map((key, i) => [key, urls[i]]))
}

export function presignPut(key: string, contentType: string): Promise<string> {
  return presign('PUT', key, UPLOAD_URL_TTL_SECONDS, contentType)
}

export async function deleteObjects(keys: string[]): Promise<{ errors: string[] }> {
  const { client, internalEndpoint, bucket } = config()
  const unique = [...new Set(keys)]
  const errors: string[] = []
  for (let i = 0; i < unique.length; i += DELETE_CONCURRENCY) {
    await Promise.all(
      unique.slice(i, i + DELETE_CONCURRENCY).map(async (key) => {
        try {
          const res = await client.fetch(objectUrl(internalEndpoint, bucket, key), { method: 'DELETE' })
          await res.body?.cancel()
          if (!res.ok && res.status !== 404) errors.push(`${key} (HTTP ${res.status})`)
        } catch (e) {
          errors.push(`${key} (${e instanceof Error ? e.message : String(e)})`)
        }
      }),
    )
  }
  return { errors }
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodeXml = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => XML_ENTITIES[e])

export async function listKeys(prefix: string): Promise<string[]> {
  const { client, internalEndpoint, bucket } = config()
  const keys: string[] = []
  let token: string | null = null
  do {
    const url = new URL(`${internalEndpoint}/${bucket}`)
    url.searchParams.set('list-type', '2')
    url.searchParams.set('prefix', prefix)
    if (token) url.searchParams.set('continuation-token', token)
    const res = await client.fetch(url.toString())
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
