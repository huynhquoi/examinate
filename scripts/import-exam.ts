/**
 * Nhập một đề TOEIC từ Excel vào DB.
 *
 *   npx tsx scripts/import-exam.ts <de.xlsx> --media <thu-muc> --title "Tên đề" [--remote]
 *
 * THỨ TỰ CÓ CHỦ ĐÍCH:
 *   1. parse       — đọc Excel, giữ số dòng gốc
 *   2. validate    — mọi luật ở validate-exam.ts. Fail thì DỪNG, chưa chạm mạng
 *   3. upload      — media lên bucket private
 *   4. ghi DB      — một lời gọi import_exam() = một transaction
 *   5. dọn         — upload lỗi ở bước 4 thì xoá file đã lên
 *
 * Validate TRƯỚC upload: upload 21 MB rồi mới phát hiện thiếu câu 77 là để lại
 * rác trong bucket và mất thời gian của GV.
 *
 * Script này chạy bằng service_role → CHỈ chạy local trên máy GV, không deploy.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { parseWorkbook, WorkbookFormatError } from './lib/exam-import/parse-workbook.ts'
import { stripXlsxComments } from './lib/exam-import/strip-xlsx-comments.ts'
import { formatIssues, validateExam } from './lib/exam-import/validate-exam.ts'
import {
  buildImportPayload,
  collectMediaFileNames,
} from './lib/exam-import/build-import-payload.ts'
import {
  BUCKET,
  deleteUploaded,
  MediaUploadError,
  uploadMedia,
} from './lib/exam-import/upload-media.ts'
import {
  isFfprobeAvailable,
  probeAudioDurationSeconds,
} from './lib/exam-import/probe-audio-duration.ts'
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
  const book = new ExcelJS.Workbook()
  // Gỡ comment trước: ExcelJS chết khi đọc comment do editor khác ghi.
  await book.xlsx.load((await stripXlsxComments(JSZip, readFileSync(xlsxPath))) as never)
  wb = parseWorkbook(book)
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
const issues = validateExam(wb, {
  // CLI có đĩa → kiểm được file tồn tại thật.
  media: { exists: (f) => existsSync(join(mediaDir, f)), where: `${mediaDir}/` },
})
if (issues.length > 0) {
  console.error(`\n✗ ${issues.length} lỗi — KHÔNG ghi gì vào DB, KHÔNG upload gì:\n`)
  console.error(formatIssues(issues))
  console.error('')
  process.exit(1)
}
// Không in số luật: con số đó lệch mỗi lần thêm luật, và một dòng "✓ 23 luật"
// trong khi validator có 26 luật là dòng log nói dối.
console.log('  ✓ không lỗi nào')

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

// ── 4 + 5. Upload media rồi ghi DB — MỘT khối try/catch ─────────────────────
//
// Hai bước phải nằm CÙNG một try: bản trước để `uploadMedia` ngoài try, nên một
// file sai đuôi ở giữa danh sách làm process chết vì unhandled rejection và những
// file đã lên bucket thành rác VĨNH VIỄN — chưa có hàng `exams` nào để truy vết
// chúng về đâu. Đề thật ~54 file thì đó không phải tình huống hiếm.
const examId = crypto.randomUUID()
const mediaFiles = collectMediaFileNames(wb)
let uploadedPaths: string[] = []

try {
  console.log(`\n→ Upload ${mediaFiles.length} file media`)
  const uploaded = await uploadMedia(supabase, examId, mediaDir, mediaFiles)
  uploadedPaths = uploaded.uploadedPaths
  console.log(`  ✓ ${uploadedPaths.length} file vào bucket exam-media/${examId}/`)

  console.log('\n→ Ghi DB')
  const payload = {
    ...buildImportPayload(wb, {
      title: examTitle,
      pathByFileName: uploaded.pathByFileName,
      // CLI có ffprobe — đo trực tiếp trên file trên đĩa.
      audioDurationSeconds: (f) => probeAudioDurationSeconds(join(mediaDir, f)),
    }),
    exam_id: examId,
    created_by: teacherId,
  }
  // In tổng độ dài băng theo part: đó là con số quyết định deadline Listening, và GV
  // cần thấy nó để đối chiếu với sách ("Part 3 dài 17 phút" nghe đúng hay sai).
  const byPart = new Map<number, { files: number; seconds: number }>()
  for (const g of payload.groups) {
    if (g.audio_duration_seconds === null) continue
    const cur = byPart.get(g.part) ?? { files: 0, seconds: 0 }
    byPart.set(g.part, {
      files: cur.files + 1,
      seconds: cur.seconds + g.audio_duration_seconds,
    })
  }
  for (const [part, v] of [...byPart.entries()].sort(([a], [b]) => a - b)) {
    console.log(`  Part ${part}: ${v.files} file · ${v.seconds}s`)
  }

  const { data, error } = await supabase.rpc('import_exam', { payload })
  if (error) throw new Error(error.message)

  console.log(`\n✓ Nhập xong. exam_id = ${data}`)
  console.log(`  ${wb.questions.length} câu · ${wb.groups.length} group · ${uploadedPaths.length} file media\n`)
} catch (err) {
  console.error(`\n✗ Thất bại: ${err instanceof Error ? err.message : String(err)}`)

  // Lỗi từ `uploadMedia` mang theo danh sách file đã lên trước khi nó chết —
  // `uploadedPaths` ở scope này còn rỗng trong đúng trường hợp đó.
  const orphans = err instanceof MediaUploadError ? err.uploadedPaths : uploadedPaths

  if (orphans.length === 0) {
    console.error('  Chưa có file nào lên bucket. DB không bị ghi gì (transaction rollback).\n')
    process.exit(1)
  }

  console.error(`  Đang dọn ${orphans.length} file đã upload…`)
  const cleanup = await deleteUploaded(supabase, orphans)
  if (cleanup.failedPaths.length === 0) {
    console.error(`  ✓ đã dọn ${cleanup.removed} file. DB không bị ghi gì (transaction rollback).\n`)
  } else {
    // KHÔNG in "đã dọn" khi chưa dọn được. GV tin câu đó và sẽ không đi kiểm bucket.
    console.error(`  ⚠ dọn KHÔNG hết: ${cleanup.removed} xoá được, ${cleanup.failedPaths.length} còn lại`)
    if (cleanup.message !== null) console.error(`    Storage nói: ${cleanup.message}`)
    console.error(`    Rác cần xoá tay trong bucket ${BUCKET}:`)
    for (const p of cleanup.failedPaths) console.error(`      ${p}`)
    console.error('  DB không bị ghi gì (transaction rollback).\n')
  }
  process.exit(1)
}
