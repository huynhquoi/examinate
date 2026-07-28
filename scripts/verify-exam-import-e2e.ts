/**
 * Test end-to-end luồng nhập đề trên LOCAL stack.
 *
 * Sinh một file .xlsx 200 câu hợp lệ từ fixture + mp3 THẬT bằng ffmpeg (để
 * ffprobe có gì mà đọc), chạy trọn luồng import, rồi kiểm DB.
 *
 * Vì sao mp3 thật chứ không phải file rỗng: `probeAudioDurationSeconds` gọi
 * ffprobe. File rỗng thì nó fail, và ta sẽ không bao giờ biết bước trích duration
 * có chạy đúng hay không — mà đó là dữ liệu phase 07 phụ thuộc vào.
 *
 * Chạy: npm run verify:exam-import
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './lib/exam-import/parse-workbook.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'

const work = join(tmpdir(), `examinate-e2e-${process.pid}`)
const mediaDir = join(work, 'media')
const xlsxPath = join(work, 'de-test.xlsx')

let failed = 0
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failed++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

rmSync(work, { recursive: true, force: true })
mkdirSync(mediaDir, { recursive: true })

// ── Media thật ──────────────────────────────────────────────────────────────
const fixture = buildValidExamFixture()
// Độ dài khác nhau mỗi part để phát hiện nếu importer gán lẫn duration.
const DURATIONS: Record<string, number> = {
  'part1.mp3': 5, 'part2.mp3': 7, 'part3.mp3': 11, 'part4.mp3': 13,
}
console.log('\n→ Sinh media thật bằng ffmpeg')
for (const f of fixture.mediaFiles) {
  const out = join(mediaDir, f)
  if (f.endsWith('.mp3')) {
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono',
      '-t', String(DURATIONS[f] ?? 3), '-c:a', 'libmp3lame', '-b:a', '64k', out,
    ])
  } else {
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:d=1',
      '-frames:v', '1', out,
    ])
  }
}
console.log(`  ${fixture.mediaFiles.length} file`)

// ── Sinh xlsx ───────────────────────────────────────────────────────────────
console.log('→ Sinh .xlsx 200 câu')
{
  const wb = new ExcelJS.Workbook()
  const gs = wb.addWorksheet('Groups')
  gs.getRow(1).values = [...GROUPS_HEADER]
  for (const g of fixture.groups) {
    gs.getRow(g.excelRow).values = [
      g.groupKey, g.part, g.order, g.audioFile, g.imageFile,
      g.passageCells[0], g.passageCells[1], g.passageCells[2], g.transcript,
    ]
  }
  const qs = wb.addWorksheet('Questions')
  qs.getRow(1).values = [...QUESTIONS_HEADER]
  for (const q of fixture.questions) {
    qs.getRow(q.excelRow).values = [
      q.groupKey, q.questionNo, q.questionText,
      q.optA, q.optB, q.optC, q.optD,
      q.answer, q.answerCheck, q.explanation,
    ]
  }
  await wb.xlsx.writeFile(xlsxPath)
}

// ── Chạy importer thật ──────────────────────────────────────────────────────
console.log('→ Chạy scripts/import-exam.ts\n')
let stdout: string
try {
  stdout = execFileSync(
    'npx',
    ['tsx', 'scripts/import-exam.ts', xlsxPath, '--media', mediaDir, '--title', '[E2E] Đề test'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
} catch (err) {
  const e = err as { stdout?: string; stderr?: string }
  console.error(e.stdout ?? '')
  console.error(e.stderr ?? '')
  console.error('\n✗ importer thất bại\n')
  rmSync(work, { recursive: true, force: true })
  process.exit(1)
}
console.log(stdout.split('\n').map((l) => `    ${l}`).join('\n'))

const examId = /exam_id = ([0-9a-f-]{36})/.exec(stdout)?.[1]
check(!!examId, 'importer trả về exam_id', examId ?? 'không parse được')
if (!examId) { rmSync(work, { recursive: true, force: true }); process.exit(1) }

// ── Kiểm DB ─────────────────────────────────────────────────────────────────
console.log('\n══ kiểm DB ══')
const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const count = async (table: string) => {
  const { count: n } = await admin.from(table).select('*', { count: 'exact', head: true }).eq('exam_id', examId)
  return n ?? 0
}
check((await count('questions')) === 200, 'đúng 200 câu', String(await count('questions')))
check((await count('question_groups')) === fixture.groups.length, `đúng ${fixture.groups.length} group`, String(await count('question_groups')))
check((await count('exam_audio_parts')) === 4, 'đúng 4 hàng exam_audio_parts', String(await count('exam_audio_parts')))

// Duration phải khớp từng part — bắt lỗi gán lẫn.
const { data: audio } = await admin
  .from('exam_audio_parts').select('part, duration_seconds, audio_url')
  .eq('exam_id', examId).order('part')
for (const a of audio ?? []) {
  const want = DURATIONS[`part${a.part}.mp3`]
  check(a.duration_seconds === want, `Part ${a.part} duration = ${want}s`, `${a.duration_seconds}s`)
  check(a.audio_url === `${examId}/part${a.part}.mp3`, `Part ${a.part} audio_url đúng đường dẫn`, a.audio_url)
}

// Part 2 phải không có option_d.
const { data: p2 } = await admin.from('questions').select('question_no, option_d, correct_answer')
  .eq('exam_id', examId).eq('part', 2)
check(p2?.length === 25, 'Part 2 có 25 câu', String(p2?.length))
check(p2?.every((q) => q.option_d === null) ?? false, 'Part 2: mọi câu option_d = NULL')
check(p2?.every((q) => ['A','B','C'].includes(q.correct_answer)) ?? false, 'Part 2: đáp án chỉ A/B/C')

// Media đã lên bucket.
const { data: files } = await admin.storage.from('exam-media').list(examId)
check((files?.length ?? 0) === fixture.mediaFiles.length,
  `bucket có ${fixture.mediaFiles.length} file`, String(files?.length))

// ── Dọn ─────────────────────────────────────────────────────────────────────
await admin.storage.from('exam-media').remove((files ?? []).map((f) => `${examId}/${f.name}`))
await admin.from('exams').delete().eq('id', examId)
rmSync(work, { recursive: true, force: true })

console.log(failed ? `\n✗ ${failed} phép thử FAIL\n` : '\n✓ luồng nhập đề end-to-end đúng\n')
process.exit(failed ? 1 : 0)
