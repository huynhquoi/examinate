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
import { openMediaStorage } from './lib/media-storage.ts'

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

console.log(`\n→ Đọc ${xlsxPath}`)
let wb
try {
  const book = new ExcelJS.Workbook()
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

console.log('\n→ Validate')
const issues = validateExam(wb, {
  media: { exists: (f) => existsSync(join(mediaDir, f)), where: `${mediaDir}/` },
})
if (issues.length > 0) {
  console.error(`\n✗ ${issues.length} lỗi — KHÔNG ghi gì vào DB, KHÔNG upload gì:\n`)
  console.error(formatIssues(issues))
  console.error('')
  process.exit(1)
}
console.log('  ✓ không lỗi nào')

const env = useRemote ? readRemoteServiceEnv() : readLocalSupabaseEnv()
const supabase = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const storage = openMediaStorage(useRemote ? 'remote' : 'local')
console.log(`\n→ Đích: ${useRemote ? 'REMOTE' : 'LOCAL'}  ${env.apiUrl} · media: bucket ${storage.bucket}`)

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

const examId = crypto.randomUUID()
const mediaFiles = collectMediaFileNames(wb)
let uploadedPaths: string[] = []

try {
  console.log(`\n→ Upload ${mediaFiles.length} file media`)
  const uploaded = await uploadMedia(storage, examId, mediaDir, mediaFiles)
  uploadedPaths = uploaded.uploadedPaths
  console.log(`  ✓ ${uploadedPaths.length} file vào bucket ${storage.bucket}/${examId}/`)

  console.log('\n→ Ghi DB')
  const payload = {
    ...buildImportPayload(wb, {
      title: examTitle,
      pathByFileName: uploaded.pathByFileName,
      audioDurationSeconds: (f) => probeAudioDurationSeconds(join(mediaDir, f)),
    }),
    exam_id: examId,
    created_by: teacherId,
  }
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

  // import_exam runs in one DB transaction: any failure writes nothing.
  const { data, error } = await supabase.rpc('import_exam', { payload })
  if (error) throw new Error(error.message)

  console.log(`\n✓ Nhập xong. exam_id = ${data}`)
  console.log(`  ${wb.questions.length} câu · ${wb.groups.length} group · ${uploadedPaths.length} file media\n`)
} catch (err) {
  console.error(`\n✗ Thất bại: ${err instanceof Error ? err.message : String(err)}`)

  const orphans = err instanceof MediaUploadError ? err.uploadedPaths : uploadedPaths

  if (orphans.length === 0) {
    console.error('  Chưa có file nào lên bucket. DB không bị ghi gì (transaction rollback).\n')
    process.exit(1)
  }

  console.error(`  Đang dọn ${orphans.length} file đã upload…`)
  const cleanup = await deleteUploaded(storage, orphans)
  if (cleanup.failedPaths.length === 0) {
    console.error(`  ✓ đã dọn ${cleanup.removed} file. DB không bị ghi gì (transaction rollback).\n`)
  } else {
    console.error(`  ⚠ dọn KHÔNG hết: ${cleanup.removed} xoá được, ${cleanup.failedPaths.length} còn lại`)
    if (cleanup.message !== null) console.error(`    Storage nói: ${cleanup.message}`)
    console.error(`    Rác cần xoá tay trong bucket ${storage.bucket}:`)
    for (const p of cleanup.failedPaths) console.error(`      ${p}`)
    console.error('  DB không bị ghi gì (transaction rollback).\n')
  }
  process.exit(1)
}
