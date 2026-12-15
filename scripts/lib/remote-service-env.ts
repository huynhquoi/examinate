import { existsSync, readFileSync } from 'node:fs'

const ENV_FILE = '.env.db-remote'

export type RemoteServiceEnv = {
  apiUrl: string
  serviceRoleKey: string
}

export function readDbRemoteEnvFile(): Record<string, string> {
  if (!existsSync(ENV_FILE)) {
    fail(`Không thấy ${ENV_FILE}.`)
  }

  const vars: Record<string, string> = {}
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return vars
}

export function readRemoteServiceEnv(): RemoteServiceEnv {
  const vars = readDbRemoteEnvFile()

  const dbUrl = vars.SUPABASE_DB_URL ?? ''
  const ref = /db\.([a-z0-9]{20})\.supabase\.co/.exec(dbUrl)?.[1]
    ?? /postgres\.([a-z0-9]{20}):/.exec(dbUrl)?.[1]
  const apiUrl = vars.SUPABASE_URL || (ref ? `https://${ref}.supabase.co` : '')
  const serviceRoleKey = vars.SUPABASE_SERVICE_ROLE_KEY ?? ''

  if (!apiUrl) {
    fail(`Không suy ra được API URL từ SUPABASE_DB_URL trong ${ENV_FILE}. Thêm SUPABASE_URL= tường minh.`)
  }
  if (!serviceRoleKey) {
    fail(
      `${ENV_FILE} chưa có SUPABASE_SERVICE_ROLE_KEY.\n\n` +
        '  Nhập đề lên REMOTE cần key này (ghi bảng questions + upload bucket private).\n' +
        '  Lấy ở: Dashboard → Settings → API keys → secret / service_role\n\n' +
        '  Đọc phần "NỚI LỎNG CÓ Ý THỨC" ở đầu scripts/lib/remote-service-env.ts\n' +
        '  trước khi thêm — và nếu không muốn, hãy nhập đề trên LOCAL (bỏ cờ --remote).',
    )
  }

  return { apiUrl, serviceRoleKey }
}

export function fail(message: string): never {
  console.error(`✗ ${message}`)
  process.exit(1)
}
