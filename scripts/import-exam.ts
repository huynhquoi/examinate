/**
 * Nhập một đề TOEIC từ Excel vào DB.
 *
 *   npx tsx scripts/import-exam.ts <de.xlsx> --media <thu-muc> --title "Tên đề" [--remote]
 *
 * THỨ TỰ CÓ CHỦ ĐÍCH:
 *   1. parse       — đọc Excel, giữ số dòng gốc
 *   2. validate    — 23 luật. Fail thì DỪNG, chưa chạm mạng
 *   3. upload      — media lên bucket private
 *   4. ghi DB      — một lời gọi import_exam() = một transaction
 *   5. dọn         — upload lỗi ở bước 4 thì xoá file đã lên
 *
 * Validate TRƯỚC upload: upload 21 MB rồi mới phát hiện thiếu câu 77 là để lại
 * rác trong bucket và mất thời gian của GV.
 *
 * Script này chạy bằng service_role → CHỈ chạy local trên máy GV, không deploy.
 */
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { parseWorkbook, WorkbookFormatError } from './lib/exam-import/parse-workbook.ts'
import { formatIssues, validateExam } from './lib/exam-import/validate-exam.ts'
import {
  buildImportPayload,
  collectMediaFileNames,
} from './lib/exam-import/build-import-payload.ts'
import { deleteUploaded, uploadMedia } from './lib/exam-import/upload-media.ts'
import { isFfprobeAvailable } from './lib/exam-import/probe-audio-duration.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { readRemoteServiceEnv } from './lib/remote-service-env.ts'

// ── Tham số ─────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const flag = (name: string): string | null => {
  const i = args.indexOf(`--${name}`)
  return i !== -1 && args[i + 1] ? args[i + 1] : null
}
const xlsxPath = args.find((a) => !a.startsWith('--') && a.endsWith('.xlsx'))
const mediaDir = flag('media')
const title = flag('title')
const useRemote = args.includes('--remote')

if (!xlsxPath || !mediaDir) {
  console.error(
    'Dùng: npx tsx scripts/import-exam.ts <de.xlsx> --media <thu-muc> [--title "Tên"] [--remote]',
  )
  process.exit(1)
}
for (const [label, p] of [['File Excel', xlsxPath], ['Thư mục media', mediaDir]] as const) {
  if (!existsSync(p)) {
    console.error(`✗ ${label} không tồn tại: ${p}`)
    process.exit(1)
  }
}
if (!isFfprobeAvailable()) {
  console.error('✗ Không có ffprobe. Cài: brew install ffmpeg')
  process.exit(1)
}

const examTitle = title ?? basename(xlsxPath, '.xlsx')

// ── 1. Parse ────────────────────────────────────────────────────────────────
console.log(`\n→ Đọc ${xlsxPath}`)
let wb
try {
  wb = await parseWorkbook(xlsxPath)
} catch (err) {
  if (err instanceof WorkbookFormatError) {
    console.error(`\n✗ ${err.message}\n`)
    process.exit(1)
  }
  throw err
}
console.log(`  ${wb.groups.length} group · ${wb.questions.length} câu`)

// ── 2. Validate ─────────────────────────────────────────────────────────────
console.log('\n→ Validate')
const issues = validateExam(wb, { mediaDir })
if (issues.length > 0) {
  console.error(`\n✗ ${issues.length} lỗi — KHÔNG ghi gì vào DB, KHÔNG upload gì:\n`)
  console.error(formatIssues(issues))
  console.error('')
  process.exit(1)
}
console.log('  ✓ 23 luật đều đúng')

// ── 3. Kết nối ──────────────────────────────────────────────────────────────
const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const supabase = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
console.log(`\n→ Đích: ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl}`)

// GV sở hữu đề. Lấy user đầu tiên nếu không chỉ định.
const teacherId = flag('teacher') ?? (await firstTeacherId())
async function firstTeacherId(): Promise<string> {
  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1 })
  if (error || !data.users[0]) {
    console.error('✗ Không tìm được tài khoản GV nào. Tạo user trong Dashboard trước.')
    process.exit(1)
  }
  return data.users[0].id
}
console.log(`  GV sở hữu đề: ${teacherId}`)

// ── 4. Upload media ─────────────────────────────────────────────────────────
const examId = crypto.randomUUID()
const mediaFiles = collectMediaFileNames(wb)
console.log(`\n→ Upload ${mediaFiles.length} file media`)
const { pathByFileName, uploadedPaths } = await uploadMedia(supabase, examId, mediaDir, mediaFiles)
console.log(`  ✓ ${uploadedPaths.length} file vào bucket exam-media/${examId}/`)

// ── 5. Ghi DB (một transaction) ─────────────────────────────────────────────
console.log('\n→ Ghi DB')
try {
  const payload = {
    ...buildImportPayload(wb, { title: examTitle, mediaDir, pathByFileName }),
    exam_id: examId,
    created_by: teacherId,
  }
  for (const a of payload.audio_parts) {
    console.log(`  Part ${a.part}: ${a.duration_seconds}s`)
  }

  const { data, error } = await supabase.rpc('import_exam', { payload })
  if (error) throw new Error(error.message)

  console.log(`\n✓ Nhập xong. exam_id = ${data}`)
  console.log(`  ${wb.questions.length} câu · ${wb.groups.length} group · ${uploadedPaths.length} file media\n`)
} catch (err) {
  console.error(`\n✗ Ghi DB thất bại: ${err instanceof Error ? err.message : String(err)}`)
  console.error('  Đang dọn file đã upload…')
  await deleteUploaded(supabase, uploadedPaths)
  console.error('  ✓ đã dọn. DB không bị ghi gì (transaction rollback).\n')
  process.exit(1)
}
