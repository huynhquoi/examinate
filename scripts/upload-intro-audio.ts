/**
 * Nạp phần mở đầu bài nghe lên bucket. Dùng chung MỌI đề.
 *
 *   npx tsx scripts/upload-intro-audio.ts <chinh-am-luong.mp3> <directions.mp3> [--remote]
 *   npm run upload:intro -- templates/audio_check.mp3 templates/p1_instruction.mp3
 *
 * ─── VÌ SAO LÀ SCRIPT, KHÔNG PHẢI MỘT TRANG ────────────────────────────────
 *
 * Hai file này dùng chung mọi đề và gần như không đổi — dựng một trang GV cho việc
 * chạy vài lần trong đời dự án là xây tool cho một quy trình chưa tồn tại. Cùng lý do
 * `seed:scores` là script chứ không phải trang.
 *
 * ─── VÌ SAO KHÔNG COMMIT HAI FILE VÀO GIT ──────────────────────────────────
 *
 * `directions.mp3` là giọng đọc trong đĩa ETS — nội dung sách có bản quyền (NEVER #6).
 * `.gitignore` chặn `*.mp3` chính vì việc này: history không xoá được, bucket thì dọn
 * được. Giữ file nguồn ở `templates/` (đã bị gitignore) và nạp bằng script.
 *
 * ─── GHI ĐÈ LÀ CHỦ ĐÍCH ────────────────────────────────────────────────────
 *
 * Path cố định + `upsert: true`. Đổi file = chạy lại script, không migration, không
 * deploy. Signed URL sinh mới ở mỗi `start-attempt` nên học sinh lấy bản mới ngay.
 */
import { readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

/** Trùng với `INTRO_VOLUME_PATH` / `INTRO_DIRECTIONS_PATH` ở `_shared/signed-urls.ts`.
 *  File đó là Deno (`npm:` specifier) nên script Node không import được. */
const TARGETS = [
  { path: '_intro/volume.mp3', what: 'chỉnh âm lượng' },
  { path: '_intro/directions.mp3', what: 'directions' },
] as const

const BUCKET = 'exam-media'
const ALLOWED = new Set(['.mp3', '.m4a', '.aac'])
/** Bucket giới hạn 50 MiB; phần mở đầu chỉ nên vài trăm KB. Quá ngưỡng gần như
 *  chắc chắn là chọn nhầm file (ví dụ cả băng 45 phút). */
const MAX_BYTES = 5 * 1024 * 1024

const args = process.argv.slice(2)
const useRemote = args.includes('--remote')
const files = args.filter((a) => !a.startsWith('--'))

if (files.length !== 2) {
  console.error(
    'Cần ĐÚNG hai file, theo thứ tự: chỉnh âm lượng, rồi directions.\n' +
      '  npm run upload:intro -- <am-luong.mp3> <directions.mp3> [--remote]',
  )
  process.exit(1)
}

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const supabase = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

console.log(`\n→ Đích: ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}\n`)

for (const [i, target] of TARGETS.entries()) {
  const source = files[i]
  const ext = extname(source).toLowerCase()

  if (!ALLOWED.has(ext)) {
    console.error(`✗ "${source}" đuôi ${ext} không được phép. Chỉ .mp3/.m4a/.aac.`)
    process.exit(1)
  }

  let bytes: Buffer
  try {
    bytes = readFileSync(source)
  } catch {
    console.error(`✗ Không đọc được "${source}".`)
    process.exit(1)
  }

  if (bytes.byteLength > MAX_BYTES) {
    console.error(
      `✗ "${source}" nặng ${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB — quá lớn cho một ` +
        'đoạn mở đầu. Có phải bạn chọn nhầm file cả băng không?',
    )
    process.exit(1)
  }

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(target.path, bytes, { contentType: 'audio/mpeg', upsert: true })

  if (error) {
    console.error(`✗ Nạp ${target.what} thất bại: ${error.message}`)
    process.exit(1)
  }

  console.log(
    `  ${target.what.padEnd(16)} ${basename(source).padEnd(24)} → ${target.path}  ` +
      `(${(bytes.byteLength / 1024).toFixed(0)} KB)`,
  )
}

console.log('\n✓ Đã nạp phần mở đầu. Mọi đề dùng chung hai file này.\n')
