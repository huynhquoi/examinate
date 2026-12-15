import { AwsClient } from 'npm:aws4fetch@1.0.20'
import { deleteKeys, listKeys as listS3Keys, presign, type S3Target } from './media-s3-core.ts'

const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60

let cached: S3Target | null = null

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim()
  if (!value) throw new Error(`Thiếu biến môi trường ${name} cho media storage (S3).`)
  return value
}

function target(): S3Target {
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

export async function presignGet(keys: string[], ttlSeconds: number): Promise<Map<string, string>> {
  const unique = [...new Set(keys)]
  const urls = await Promise.all(unique.map((key) => presign(target(), 'GET', key, ttlSeconds)))
  return new Map(unique.map((key, i) => [key, urls[i]]))
}

export function presignPut(key: string, contentType: string): Promise<string> {
  return presign(target(), 'PUT', key, UPLOAD_URL_TTL_SECONDS, contentType)
}

export async function deleteObjects(keys: string[]): Promise<{ errors: string[] }> {
  const { failed } = await deleteKeys(target(), keys)
  return { errors: failed.map((f) => `${f.key} (${f.reason})`) }
}

export function listKeys(prefix: string): Promise<string[]> {
  return listS3Keys(target(), prefix)
}
