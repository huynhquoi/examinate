import { AwsClient } from 'aws4fetch'
import {
  deleteKeys,
  type DeleteFailure,
  listKeys,
  objectUrl,
  presign,
  type S3Target,
} from '../../supabase/functions/_shared/media-s3-core.ts'
import { readMediaEnv, type MediaEnv, type MediaTarget } from './media-env.ts'

export type MediaStorage = {
  bucket: string
  presignGet(key: string, ttlSeconds: number): Promise<string>
  presignPut(key: string, contentType: string, ttlSeconds: number): Promise<string>
  putObject(key: string, body: Uint8Array, contentType: string): Promise<void>
  headObject(key: string): Promise<{ size: number; contentType: string | null } | null>
  deleteObjects(keys: string[]): Promise<{ failed: DeleteFailure[] }>
  listKeys(prefix: string): Promise<string[]>
  // Signed request to a bucket subresource such as "cors".
  fetchBucket(subresource: string, init?: RequestInit): Promise<Response>
}

export function createMediaStorage(env: MediaEnv): MediaStorage {
  const client = new AwsClient({
    accessKeyId: env.accessKeyId,
    secretAccessKey: env.secretAccessKey,
    region: env.region,
    service: 's3',
  })
  // Scripts run on the host, so the browser-facing endpoint is reachable directly.
  const t: S3Target = { client, endpoint: env.endpoint, internalEndpoint: env.endpoint, bucket: env.bucket }
  const url = (key: string) => objectUrl(env.endpoint, env.bucket, key)

  return {
    bucket: env.bucket,
    presignGet: (key, ttl) => presign(t, 'GET', key, ttl),
    presignPut: (key, contentType, ttl) => presign(t, 'PUT', key, ttl, contentType),
    async putObject(key, body, contentType) {
      const res = await client.fetch(url(key), { method: 'PUT', body, headers: { 'content-type': contentType } })
      if (!res.ok) throw new Error(`PUT "${key}" thất bại: HTTP ${res.status} ${await res.text()}`)
      await res.body?.cancel()
    },
    async headObject(key) {
      const res = await client.fetch(url(key), { method: 'HEAD' })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`HEAD "${key}" thất bại: HTTP ${res.status}`)
      return { size: Number(res.headers.get('content-length') ?? 0), contentType: res.headers.get('content-type') }
    },
    deleteObjects: (keys) => deleteKeys(t, keys),
    listKeys: (prefix) => listKeys(t, prefix),
    fetchBucket: (subresource, init) => client.fetch(`${env.endpoint}/${env.bucket}?${subresource}`, init),
  }
}

export function openMediaStorage(target: MediaTarget): MediaStorage {
  return createMediaStorage(readMediaEnv(target))
}

export function isPresignedUrlFor(url: unknown, key: string): boolean {
  if (typeof url !== 'string') return false
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol)
      && decodeURIComponent(u.pathname).endsWith(`/${key}`)
      && u.searchParams.has('X-Amz-Signature')
  } catch {
    return false
  }
}
