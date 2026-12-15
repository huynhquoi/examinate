import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readMediaEnv } from './lib/media-env.ts'

// Edge Functions run in Docker, where 127.0.0.1 is the container itself; SigV4 signs the Host, so kong:8000 fails.
const INTERNAL_ENDPOINT = 'http://host.docker.internal:55321/storage/v1/s3'

const media = readMediaEnv('local')
const vars: Record<string, string> = {
  MEDIA_S3_ENDPOINT: media.endpoint,
  MEDIA_S3_INTERNAL_ENDPOINT: INTERNAL_ENDPOINT,
  MEDIA_S3_REGION: media.region,
  MEDIA_S3_BUCKET: media.bucket,
  MEDIA_S3_ACCESS_KEY_ID: media.accessKeyId,
  MEDIA_S3_SECRET_ACCESS_KEY: media.secretAccessKey,
}

const target = join(import.meta.dirname, '..', 'supabase', 'functions', '.env')
writeFileSync(target, Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 })
chmodSync(target, 0o600)

console.log(`✓ đã ghi ${Object.keys(vars).join(', ')} vào supabase/functions/.env`)
console.log('  Khởi động lại `npx supabase functions serve` để function đọc env mới.')
