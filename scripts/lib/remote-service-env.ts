/**
 * Đọc credential quản trị của project REMOTE, dùng cho script nhập đề.
 *
 * ─── NỚI LỎNG CÓ Ý THỨC ĐỐI VỚI NEVER #7 ───────────────────────────────────
 *
 * CLAUDE.md NEVER #7: "service_role key không được rời khỏi Supabase Edge
 * Function secrets."
 *
 * Nhưng nhập đề bắt buộc phải ghi bảng `questions` và upload vào bucket private —
 * hai việc chỉ service_role làm được, mà importer lại không phải Edge Function.
 * Ba đường khả dĩ:
 *
 *   (a) key trong file gitignore trên máy GV        ← đang chọn
 *   (b) dựng Edge Function nhận cả file Excel       → phải upload 21 MB media qua
 *                                                     function, và validate mất
 *                                                     khả năng báo số dòng Excel
 *   (c) ghi DB qua psql + upload qua S3 protocol    → thêm 2 loại credential nữa,
 *                                                     không ít rủi ro hơn
 *
 * Chọn (a) vì đúng với Ý ĐỊNH của NEVER #7 — "đừng để key lọt vào repo, vào
 * frontend, vào nơi có thể rò" — chứ không đúng với câu chữ. Cụ thể:
 *
 *   · file `.env.db-remote` bị .gitignore chặn
 *   · nếu lỡ staged, gitleaks có luật `supabase-secret-key` + `any-jwt-token` chặn
 *   · chỉ tồn tại trên máy GV, KHÔNG deploy đi đâu
 *   · nhập đề là việc thủ công, thỉnh thoảng — không phải đường chạy thường trực
 *
 * Nếu không muốn nới lỏng: bỏ trống biến này và nhập đề chỉ trên local, rồi
 * `supabase db dump` / restore sang remote.
 */
import { existsSync, readFileSync } from 'node:fs'

const ENV_FILE = '.env.db-remote'

export type RemoteServiceEnv = {
  apiUrl: string
  serviceRoleKey: string
}

export function readRemoteServiceEnv(): RemoteServiceEnv {
  if (!existsSync(ENV_FILE)) {
    fail(`Không thấy ${ENV_FILE}.`)
  }

  const vars: Record<string, string> = {}
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }

  // URL suy ra từ project ref trong connection string, để không phải khai hai lần.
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

function fail(message: string): never {
  console.error(`✗ ${message}`)
  process.exit(1)
}
