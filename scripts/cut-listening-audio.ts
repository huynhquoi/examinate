/**
 * Cắt một file Listening dài thành 54 file, mỗi group một file (CLAUDE.md §6).
 *
 * HAI BƯỚC, cố ý:
 *
 *   1. npx tsx scripts/cut-listening-audio.ts --in bang.mp3 --xlsx de.xlsx --cue cue.tsv
 *      → dò khoảng nghỉ, suy ra mốc, GHI RA cue.tsv. Không cắt gì cả.
 *
 *   2. (mở cue.tsv, nghe thử, sửa mốc nào lệch)
 *
 *   3. npx tsx scripts/cut-listening-audio.ts --in bang.mp3 --xlsx de.xlsx --cue cue.tsv --cut --out media/
 *      → validate cue.tsv rồi cắt, xong tự đo lại từng file.
 *
 * Vì sao không một bước: cắt lệch một chỗ ở Part 3 làm mọi câu sau đó lệch theo, âm
 * thầm, cho tới khi học sinh thi thật. Một lần nghe thử tốn vài phút; một mốc sai tốn
 * cả buổi thi.
 *
 * Tên file đích lấy từ cột `audio_file` trong Excel — không tự đặt tên, để khỏi phải
 * đổi tên tay 54 file trước khi import.
 */
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseWorkbook, WorkbookFormatError } from './lib/exam-import/parse-workbook.ts'
import { probeAudioDurationSeconds } from './lib/exam-import/probe-audio-duration.ts'
import { stripXlsxComments } from './lib/exam-import/strip-xlsx-comments.ts'
import {
  formatTimecode,
  parseCueSheet,
  parseTimecode,
  serializeCueSheet,
} from '../src/lib/audio-cut/cue-sheet.ts'
import { cutSegments, driftedSegments } from './lib/audio-cut/cut-segments.ts'
import { DEFAULT_MIN_SILENCE_SECONDS, detectSilences } from './lib/audio-cut/detect-silences.ts'
import {
  expectedAudioFiles,
  FINE_SILENCE_SECONDS,
  proposeCues,
} from '../src/lib/audio-cut/propose-cues.ts'
import { formatCueIssues, validateCueSheet } from '../src/lib/audio-cut/validate-cue-sheet.ts'

const args = process.argv.slice(2)
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

const inPath = flag('in')
const xlsxPath = flag('xlsx')
const cuePath = flag('cue')
const outDir = flag('out')
const doCut = args.includes('--cut')
const minSilence = Number(flag('min-silence') ?? DEFAULT_MIN_SILENCE_SECONDS)
// Mốc câu 1. Bỏ trống thì script tự giải theo ràng buộc "còn đúng 100 khoảng nghỉ";
// đặt tay khi đoạn đầu còn ôm phần đọc yêu cầu và ví dụ.
const startFlag = flag('start')
const startSeconds = startFlag === undefined ? undefined : parseTimecode(startFlag)

if (!inPath || !xlsxPath || !cuePath) {
  console.error(
    '\nThiếu tham số.\n\n' +
      '  Bước 1 — đề xuất mốc:\n' +
      '    npx tsx scripts/cut-listening-audio.ts --in bang.mp3 --xlsx de.xlsx --cue cue.tsv\n\n' +
      '  Bước 2 — cắt theo mốc đã xem lại:\n' +
      '    npx tsx scripts/cut-listening-audio.ts --in bang.mp3 --xlsx de.xlsx --cue cue.tsv --cut --out media/\n\n' +
      '  Tuỳ chọn:\n' +
      '    --min-silence <giây>   ngưỡng dò khoảng lặng (mặc định 3)\n' +
      '    --start <1:35>         mốc câu 1, khi đoạn đầu còn ôm phần đọc yêu cầu\n',
  )
  process.exit(1)
}
for (const [label, p] of [['--in', inPath], ['--xlsx', xlsxPath]] as const) {
  if (!existsSync(p)) {
    console.error(`\n✗ Không thấy file ${label}: ${p}\n`)
    process.exit(1)
  }
}

// ── Đọc Excel để biết cần cắt ra những tên file nào ─────────────────────────
const book = new ExcelJS.Workbook()
try {
  await book.xlsx.load((await stripXlsxComments(JSZip, readFileSync(xlsxPath))) as never)
} catch (err) {
  console.error(`\n✗ Không mở được ${xlsxPath}: ${err instanceof Error ? err.message : err}\n`)
  process.exit(1)
}
let wb
try {
  wb = parseWorkbook(book)
} catch (err) {
  console.error(`\n✗ ${err instanceof WorkbookFormatError ? err.message : String(err)}\n`)
  process.exit(1)
}

let files: string[]
try {
  files = expectedAudioFiles(wb.groups)
} catch (err) {
  console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
}

const totalSeconds = probeAudioDurationSeconds(inPath)
console.log(`\n→ Băng gốc: ${inPath} (${formatTimecode(totalSeconds)})`)
console.log(`→ Đề cần ${files.length} file, tên lấy từ cột audio_file trong Excel`)

// ── Bước 1: đề xuất mốc ────────────────────────────────────────────────────
if (!doCut) {
  console.log(`\n→ Dò khoảng lặng (ngưỡng ${minSilence}s)…`)
  const silences = detectSilences(inPath, undefined, minSilence)
  // Lần hai ở ngưỡng MỊN — chỉ để tìm mốc câu 1. Khe hở trước một câu (~1.3s) ngắn hơn
  // ngưỡng đếm (3s) nên lần dò kia không thấy; xem `firstFileStart`.
  console.log(`→ Dò lại ở ngưỡng ${FINE_SILENCE_SECONDS}s để tìm mốc câu 1…`)
  const fineSilences = detectSilences(inPath, undefined, FINE_SILENCE_SECONDS)
  const { cues, method, note } = proposeCues(
    files,
    wb.groups,
    silences,
    totalSeconds,
    startSeconds,
    fineSilences,
  )

  writeFileSync(cuePath, serializeCueSheet(cues), 'utf8')

  console.log(`\n${method === 'counted' ? '✓ SUY RA TỪ CẤU TRÚC' : '⚠ PHỎNG ĐOÁN'}`)
  console.log(`  ${note}`)
  console.log(`\n→ Đã ghi ${cues.length} mốc vào ${cuePath}`)
  console.log('\n  Mở file đó, nghe thử vài đoạn Part 3/4, sửa mốc nào lệch, rồi chạy:')
  console.log(`    npx tsx scripts/cut-listening-audio.ts --in ${inPath} --xlsx ${xlsxPath} --cue ${cuePath} --cut --out media/\n`)
  process.exit(0)
}

// ── Bước 2: cắt theo mốc đã xem lại ────────────────────────────────────────
if (outDir === undefined) {
  console.error('\n✗ --cut cần kèm --out <thư mục>\n')
  process.exit(1)
}
if (!existsSync(cuePath)) {
  console.error(`\n✗ Không thấy ${cuePath} — chạy bước 1 trước để sinh nó.\n`)
  process.exit(1)
}
let cues
try {
  cues = parseCueSheet(readFileSync(cuePath, 'utf8'))
} catch (err) {
  console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
}

const issues = validateCueSheet(cues, files, totalSeconds)
if (issues.length > 0) {
  console.error(`\n✗ ${issues.length} lỗi trong ${cuePath} — KHÔNG cắt gì cả:\n`)
  console.error(formatCueIssues(issues))
  console.error('')
  process.exit(1)
}

const head = cues[0].startSeconds
const tail = totalSeconds - cues[cues.length - 1].endSeconds
if (head > 1) console.log(`\nℹ ${formatTimecode(head)} đầu băng KHÔNG vào file nào (directions?) — cố ý thì bỏ qua.`)
if (tail > 1) console.log(`ℹ ${formatTimecode(tail)} cuối băng KHÔNG vào file nào.`)

console.log(`\n→ Cắt ${cues.length} file vào ${outDir}/ (mono 64kbps)…`)
const results = cutSegments(inPath, cues, outDir, (done, total, file) => {
  process.stdout.write(`\r  ${done}/${total}  ${file.padEnd(24)}`)
})
process.stdout.write('\n')

const drifted = driftedSegments(results)
if (drifted.length > 0) {
  console.error(`\n✗ ${drifted.length} file có độ dài THẬT lệch khỏi mốc — timeline sẽ sai:\n`)
  for (const d of drifted.slice(0, 10)) {
    console.error(`  ${d.file}: mốc ${d.wantedSeconds.toFixed(1)}s, thật ${d.actualSeconds}s`)
  }
  console.error('')
  process.exit(1)
}

const sum = results.reduce((n, r) => n + r.actualSeconds, 0)
console.log(`\n✓ ${results.length} file · tổng ${formatTimecode(sum)} · mỗi file đã đo lại bằng ffprobe`)
console.log(`\n  Import: npm run import:exam -- ${xlsxPath} --media ${outDir} --title "..."\n`)
