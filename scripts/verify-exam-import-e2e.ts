import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './lib/exam-import/parse-workbook.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { openMediaStorage } from './lib/media-storage.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const work = join(tmpdir(), `examinate-e2e-${process.pid}`)
const mediaDir = join(work, 'media')
const xlsxPath = join(work, 'de-test.xlsx')

const h = makeHarness()
const check = h.want

rmSync(work, { recursive: true, force: true })
mkdirSync(mediaDir, { recursive: true })

const fixture = buildValidExamFixture()
const durationFor = (fileName: string): number => {
  const m = /^p(\d)-q(\d+)\.mp3$/.exec(fileName)
  if (!m) return 3
  return 3 + Number(m[1]) + (Number(m[2]) % 4)
}
console.log('\n→ Sinh media thật bằng ffmpeg')
for (const f of fixture.mediaFiles) {
  const out = join(mediaDir, f)
  if (f.endsWith('.mp3')) {
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono',
      '-t', String(durationFor(f)), '-c:a', 'libmp3lame', '-b:a', '64k', out,
    ])
  } else {
    execFileSync('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:d=1',
      '-frames:v', '1', out,
    ])
  }
}
console.log(`  ${fixture.mediaFiles.length} file`)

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
const { data: audioGroups } = await admin
  .from('question_groups')
  .select('part, order_index, audio_url, audio_duration_seconds')
  .eq('exam_id', examId)
  .not('audio_url', 'is', null)
  .order('part')
  .order('order_index')

const listeningGroups = audioGroups ?? []
check(listeningGroups.length === 54, 'đúng 54 group Listening có audio', String(listeningGroups.length))

const byPart = new Map<number, number>()
for (const g of listeningGroups) byPart.set(g.part, (byPart.get(g.part) ?? 0) + 1)
for (const [part, expected] of [[1, 6], [2, 25], [3, 13], [4, 10]] as const) {
  check(byPart.get(part) === expected, `Part ${part}: ${expected} file audio`, String(byPart.get(part)))
}

const audioUrls = listeningGroups.map((g) => g.audio_url)
check(new Set(audioUrls).size === audioUrls.length, 'không group nào dùng lại file của group khác',
  `${new Set(audioUrls).size}/${audioUrls.length} khác nhau`)

let durationMismatch = 0
for (const g of listeningGroups) {
  const fileName = String(g.audio_url).split('/').pop() ?? ''
  if (g.audio_duration_seconds !== durationFor(fileName)) durationMismatch++
}
check(durationMismatch === 0, 'mọi duration khớp độ dài file thật (ffprobe)',
  `${durationMismatch} file lệch`)

check(new Set(listeningGroups.map((g) => g.audio_duration_seconds)).size > 1,
  'ĐỐI CHỨNG: duration khác nhau giữa các file')

check(
  listeningGroups.every((g) => String(g.audio_url).startsWith(`${examId}/`)),
  'audio_url nằm trong thư mục của đề',
  String(listeningGroups[0]?.audio_url),
)

const { count: readingWithAudio } = await admin
  .from('question_groups').select('*', { count: 'exact', head: true })
  .eq('exam_id', examId).gte('part', 5).not('audio_url', 'is', null)
check(readingWithAudio === 0, 'không group Part 5-7 nào có audio', String(readingWithAudio))

const { data: p2 } = await admin.from('questions').select('question_no, option_d, correct_answer')
  .eq('exam_id', examId).eq('part', 2)
check(p2?.length === 25, 'Part 2 có 25 câu', String(p2?.length))
check(p2?.every((q) => q.option_d === null) ?? false, 'Part 2: mọi câu option_d = NULL')
check(p2?.every((q) => ['A','B','C'].includes(q.correct_answer)) ?? false, 'Part 2: đáp án chỉ A/B/C')

const storage = openMediaStorage('local')
const files = await storage.listKeys(`${examId}/`)
check(files.length === fixture.mediaFiles.length,
  `bucket có ${fixture.mediaFiles.length} file`, String(files.length))
const firstAudio = await storage.headObject(listeningGroups[0].audio_url)
check(firstAudio?.contentType === 'audio/mpeg', 'file audio lên S3 với Content-Type audio/mpeg',
  String(firstAudio?.contentType))

await storage.deleteObjects(files)
await admin.from('exams').delete().eq('id', examId)
rmSync(work, { recursive: true, force: true })

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('luồng nhập đề end-to-end đúng'))
