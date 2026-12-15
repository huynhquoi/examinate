import { readLocalSupabaseEnv } from './local-supabase-env.ts'
import { fail, readDbRemoteEnvFile } from './remote-service-env.ts'

export type MediaTarget = 'local' | 'remote'

export type MediaEnv = {
  endpoint: string
  region: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

const REMOTE_VARS = [
  'MEDIA_S3_ENDPOINT',
  'MEDIA_S3_REGION',
  'MEDIA_S3_BUCKET',
  'MEDIA_S3_ACCESS_KEY_ID',
  'MEDIA_S3_SECRET_ACCESS_KEY',
] as const

export function readMediaEnv(target: MediaTarget): MediaEnv {
  if (target === 'local') {
    const { s3 } = readLocalSupabaseEnv()
    if (!s3) {
      fail('supabase status không có S3 protocol. Bật [storage.s3_protocol] trong supabase/config.toml rồi db:stop + db:start.')
    }
    return { ...s3, endpoint: s3.endpoint.replace(/\/+$/, ''), bucket: 'exam-media' }
  }

  const vars = readDbRemoteEnvFile()
  const missing = REMOTE_VARS.filter((name) => !vars[name]?.trim())
  if (missing.length > 0) {
    // Names only: never print values, the secret key lives in the same file.
    fail(`.env.db-remote thiếu ${missing.join(', ')} (xem .env.db-remote.example).`)
  }
  const endpoint = vars.MEDIA_S3_ENDPOINT.trim().replace(/\/+$/, '')
  if (!endpoint.startsWith('https://')) fail('MEDIA_S3_ENDPOINT trong .env.db-remote phải là https://.')
  return {
    endpoint,
    region: vars.MEDIA_S3_REGION.trim(),
    bucket: vars.MEDIA_S3_BUCKET.trim(),
    accessKeyId: vars.MEDIA_S3_ACCESS_KEY_ID.trim(),
    secretAccessKey: vars.MEDIA_S3_SECRET_ACCESS_KEY.trim(),
  }
}
