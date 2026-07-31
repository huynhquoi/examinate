/**
 * Nửa STORAGE của lời hứa all-or-nothing — findings H3, H4, H5.
 *
 * `import-exam-atomicity.sql` đã chứng minh nửa DB: lỗi giữa vòng lặp thì rollback
 * trọn. Nửa Storage thì trước đây KHÔNG được kiểm, và tệ hơn: CLI in "✓ đã dọn" vô
 * điều kiện, kể cả khi chưa dọn được gì.
 *
 * Ba lỗ đang chốt lại:
 *   H3 — `uploadMedia` gọi NGOÀI try/catch → file lỗi ở giữa danh sách làm process
 *        chết vì unhandled rejection, và những file đã lên thành rác VĨNH VIỄN (chưa
 *        có hàng `exams` nào để truy vết chúng về đâu). Đề thật ~54 file.
 *   H4 — validator chỉ kiểm file TỒN TẠI, không kiểm ĐUÔI → `.wav` đi qua hết 23
 *        luật rồi chết giữa lúc upload.
 *   H5 — `deleteUploaded` nuốt lỗi.
 *
 * Chạy: npm run verify:import-cleanup
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { GROUPS_HEADER, QUESTIONS_HEADER } from './lib/exam-import/parse-workbook.ts'
import {
  BUCKET,
  deleteUploaded,
  MediaUploadError,
  uploadMedia,
} from './lib/exam-import/upload-media.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const work = join(tmpdir(), `examinate-cleanup-${process.pid}`)
const mediaDir = join(work, 'media')
rmSync(work, { recursive: true, force: true })
mkdirSync(mediaDir, { recursive: true })

const listRoot = async (): Promise<Set<string>> => {
  const { data } = await admin.storage.from(BUCKET).list('')
  return new Set((data ?? []).map((o) => o.name))
}
const listExam = async (examId: string): Promise<string[]> => {
  const { data } = await admin.storage.from(BUCKET).list(examId)
  return (data ?? []).map((o) => o.name)
}

try {
  // ── 1. `uploadMedia` ném GIỮA danh sách → lỗi phải mang theo file đã lên ────
  console.log('\n══ upload chết giữa danh sách ══')
  const examId = crypto.randomUUID()
  for (const f of ['a.mp3', 'b.mp3', 'c.mp3']) writeFileSync(join(mediaDir, f), 'x')
  writeFileSync(join(mediaDir, 'd.wav'), 'x') // đuôi ngoài allow-list

  let thrown: unknown = null
  try {
    await uploadMedia(admin, examId, mediaDir, ['a.mp3', 'b.mp3', 'd.wav', 'c.mp3'])
  } catch (err) {
    thrown = err
  }

  want(thrown instanceof MediaUploadError, 'ném MediaUploadError, không phải Error trơn',
    thrown instanceof Error ? thrown.constructor.name : String(thrown))
  const partial = thrown instanceof MediaUploadError ? thrown.uploadedPaths : []
  want(partial.length === 2, 'lỗi MANG THEO 2 file đã lên trước khi chết', JSON.stringify(partial))
  want(!partial.some((p) => p.endsWith('c.mp3')), 'không kể file sau chỗ lỗi (c.mp3 chưa lên)')

  // ĐỐI CHỨNG: 2 file đó THẬT SỰ nằm trong bucket. Không có câu này thì "dọn xong"
  // ở dưới đúng vì lý do sai — chẳng có gì để dọn.
  const before = await listExam(examId)
  want(before.length === 2, 'ĐỐI CHỨNG: bucket đang có đúng 2 file rác', JSON.stringify(before))

  // ── 2. `deleteUploaded` dọn thật và BÁO THẬT ───────────────────────────────
  console.log('\n══ dọn rác ══')
  const cleanup = await deleteUploaded(admin, partial)
  want(cleanup.removed === 2, 'báo xoá được 2 file', String(cleanup.removed))
  want(cleanup.failedPaths.length === 0, 'không file nào sót', JSON.stringify(cleanup.failedPaths))
  want(cleanup.message === null, 'không có thông điệp lỗi', String(cleanup.message))
  want((await listExam(examId)).length === 0, 'bucket đã sạch (kiểm bằng list, không tin lời báo)')

  // Đường "báo sai" mà H5 nói tới: path không tồn tại thì PHẢI vào `failedPaths`,
  // không được im lặng tính là đã xoá.
  const ghost = await deleteUploaded(admin, [`${examId}/khong-ton-tai.mp3`])
  want(ghost.removed === 0, 'path không tồn tại → removed = 0', String(ghost.removed))
  want(ghost.failedPaths.length === 1, 'path không tồn tại vào failedPaths (không nuốt)',
    JSON.stringify(ghost.failedPaths))
  want(ghost.message !== null, 'có thông điệp để CLI in ra', String(ghost.message))

  // ── 3. Validator bắt đuôi file TRƯỚC khi chạm mạng (H4) ────────────────────
  console.log('\n══ validator bắt đuôi file trước khi upload ══')
  const fixture = buildValidExamFixture()
  const xlsxPath = join(work, 'de.xlsx')
  // Đổi đuôi của MỘT file audio bất kỳ. Tên file suy từ fixture chứ không hardcode:
  // fixture dùng `p<part>-q<no>.mp3` (một file mỗi group) và tên đó đổi theo phân bố
  // group — hardcode ở đây là test sẽ âm thầm không tiêm lỗi nào nữa.
  const badSource = fixture.mediaFiles.find((f) => f.startsWith('p3-') && f.endsWith('.mp3'))!
  const badTarget = badSource.replace(/\.mp3$/, '.wav')
  const wbFiles = fixture.mediaFiles.map((f) => (f === badSource ? badTarget : f))

  {
    // Media thật: chỉ cần tồn tại — validator phải chặn ở ĐUÔI, không ở "không tồn tại".
    for (const f of wbFiles) writeFileSync(join(mediaDir, f), 'x')

    const wb = new ExcelJS.Workbook()
    const gs = wb.addWorksheet('Groups')
    gs.getRow(1).values = [...GROUPS_HEADER]
    for (const g of fixture.groups) {
      gs.getRow(g.excelRow).values = [
        g.groupKey, g.part, g.order,
        g.audioFile === badSource ? badTarget : g.audioFile,
        g.imageFile,
        g.passageCells[0], g.passageCells[1], g.passageCells[2], g.transcript,
      ]
    }
    const qs = wb.addWorksheet('Questions')
    qs.getRow(1).values = [...QUESTIONS_HEADER]
    for (const q of fixture.questions) {
      qs.getRow(q.excelRow).values = [
        q.groupKey, q.questionNo, q.questionText,
        q.optA, q.optB, q.optC, q.optD, q.answer, q.answerCheck, q.explanation,
      ]
    }
    await wb.xlsx.writeFile(xlsxPath)
  }

  const rootBefore = await listRoot()
  const run = (extraArgs: string[]) => {
    try {
      const out = execFileSync(
        'npx',
        ['tsx', 'scripts/import-exam.ts', xlsxPath, '--media', mediaDir, ...extraArgs],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      )
      return { code: 0, out, err: '' }
    } catch (err) {
      const e = err as { status?: number; stdout?: string; stderr?: string }
      return { code: e.status ?? -1, out: e.stdout ?? '', err: e.stderr ?? '' }
    }
  }

  {
    const r = run(['--title', '[CLEANUP] Duoi file sai'])
    want(r.code !== 0, 'importer thoát khác 0', String(r.code))
    want(r.err.includes(badTarget), 'nói rõ file nào sai đuôi',
      r.err.split('\n').find((l) => /wav/.test(l))?.trim() ?? '')
    want(/Groups dòng \d+/.test(r.err), 'kèm SỐ DÒNG EXCEL (sửa được)',
      r.err.split('\n').find((l) => /Groups dòng/.test(l))?.trim() ?? '')
    want(!/Upload \d+ file/.test(r.out), 'KHÔNG hề tới bước upload')
    const rootAfter = await listRoot()
    want(rootAfter.size === rootBefore.size, 'bucket không có thư mục mới nào',
      `${rootBefore.size} → ${rootAfter.size}`)
  }

  // ── 4. Upload xong nhưng ghi DB thất bại → dọn sạch (H3 ở tầng CLI) ────────
  console.log('\n══ upload xong, ghi DB thất bại ══')
  {
    // Đề hợp lệ, nhưng `--teacher` là uuid không có trong auth.users → FK vỡ ở
    // `insert into exams`, tức là SAU khi upload đã xong. Đúng đường mà H3 nói tới.
    for (const f of fixture.mediaFiles) writeFileSync(join(mediaDir, f), 'x')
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
        q.optA, q.optB, q.optC, q.optD, q.answer, q.answerCheck, q.explanation,
      ]
    }
    await wb.xlsx.writeFile(xlsxPath)

    const ghostTeacher = crypto.randomUUID()
    const r = run(['--title', '[CLEANUP] GV khong ton tai', '--teacher', ghostTeacher])
    want(r.code !== 0, 'importer thoát khác 0', String(r.code))
    want(/Upload \d+ file/.test(r.out), 'ĐỐI CHỨNG: đã upload thật rồi mới lỗi',
      r.out.split('\n').find((l) => /Upload/.test(l))?.trim() ?? '')
    want(/Đang dọn \d+ file/.test(r.err), 'CLI nói đang dọn bao nhiêu file')
    want(/✓ đã dọn \d+ file/.test(r.err), 'CLI xác nhận dọn xong',
      r.err.split('\n').find((l) => /đã dọn/.test(l))?.trim() ?? '')
    want(!/⚠ dọn KHÔNG hết/.test(r.err), 'không có file nào sót lại')

    const rootAfter = await listRoot()
    const leaked = [...rootAfter].filter((n) => !rootBefore.has(n))
    want(leaked.length === 0, 'bucket KHÔNG còn thư mục rác nào (kiểm bằng list)',
      JSON.stringify(leaked))

    const { count } = await admin
      .from('exams').select('*', { count: 'exact', head: true })
      .like('title', '[CLEANUP]%')
    want((count ?? 0) === 0, 'DB không có hàng exams nào của lần chạy lỗi', String(count))
  }

  console.log('\n══ harness tự kiểm ══')
  want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  rmSync(work, { recursive: true, force: true })
}

process.exit(h.summary('atomicity phía Storage đúng'))
