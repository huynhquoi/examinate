import { execFileSync } from 'node:child_process'

export type LocalEnv = {
  apiUrl: string
  anonKey: string
  publishableKey: string
  serviceRoleKey: string
  dbUrl: string
}

function parseEnvOutput(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of raw.split('\n')) {
    const m = /^([A-Z0-9_]+)="(.*)"$/.exec(line.trim())
    if (m) out[m[1]] = m[2]
  }
  return out
}

export function readLocalSupabaseEnv(): LocalEnv {
  let raw: string
  try {
    raw = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    throw new Error(
      'Không đọc được trạng thái Supabase local. Chạy `npm run db:start` trước.',
    )
  }

  const env = parseEnvOutput(raw)
  const missing = (['API_URL', 'ANON_KEY', 'PUBLISHABLE_KEY', 'SERVICE_ROLE_KEY', 'DB_URL'] as const).filter(
    (k) => !env[k],
  )
  if (missing.length) {
    throw new Error(`Thiếu ${missing.join(', ')} trong output của supabase status.`)
  }

  return {
    apiUrl: env.API_URL,
    anonKey: env.ANON_KEY,
    publishableKey: env.PUBLISHABLE_KEY,
    serviceRoleKey: env.SERVICE_ROLE_KEY,
    dbUrl: env.DB_URL,
  }
}
