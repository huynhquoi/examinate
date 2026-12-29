import { fixtureToXlsx } from './lib/exam-import/fixture-to-xlsx.ts'
import type { ParsedWorkbook } from './lib/exam-import/exam-import-types.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  addAttemptFixtures, admin, attemptChecksum, cleanup, fixture, importFixtureExam, signIn, snapshot, xlsxCall,
} from './lib/xlsx-update-e2e-helpers.ts'

const h = makeHarness()
const want = h.want

const longVi = (n: number, tag: string) => `${tag} ${n}: ` + 'Giải thích dài giả lập, dịch nghĩa và từ vựng. '.repeat(100)
const blankMedia = (wb: ParsedWorkbook) => { for (const g of wb.groups) { g.audioFile = null; g.imageFile = null } }
const withExplanations = (tag: string) => (wb: ParsedWorkbook) => {
  for (const q of wb.questions) q.explanation = longVi(q.questionNo as number, tag)
}
const xlsxOf = (...mutations: ((wb: ParsedWorkbook) => void)[]) => {
  const wb = fixture()
  for (const m of mutations) m(wb)
  return fixtureToXlsx(wb)
}

let examId = ''
let studentId: string | null = null

try {
  const token = await signIn('gv@examinate.local', 'examinate-dev')
  const otherToken = await signIn('test@gmail.com', '123456')
  const made = await importFixtureExam('[XLSX] De cap nhat noi dung')
  examId = made.examId

  const before = await snapshot(examId)
  const tplGroup = before.groups.find((g) => g.part === 3 && g.order_index === 0)!
  const tplKey = fixture().groups.find((g) => g.part === 3 && g.order === 0)!.groupKey
  const template = `Transcript của [${tplKey}]`
  const { error: tplErr } = await admin.from('question_groups').update({ dictation_template: template }).eq('id', tplGroup.id)
  if (tplErr) throw new Error(tplErr.message)
  studentId = (await addAttemptFixtures(examId, made.teacherId, tplGroup.id as string)).studentId
  const attemptsBefore = await attemptChecksum(examId)
  const mediaOf = (s: Awaited<ReturnType<typeof snapshot>>) =>
    JSON.stringify(s.groups.map((g) => [g.id, g.audio_url, g.image_url, g.audio_duration_seconds]))
  const mediaBefore = mediaOf(before)
  const same = await xlsxOf()

  console.log('\n══ cổng auth ══')
  for (const action of ['xlsx-preview', 'xlsx-apply'] as const) {
    const none = await xlsxCall(action, { examId, file: same })
    want(none.status === 401, `${action} không token → 401`, String(none.status))
    const other = await xlsxCall(action, { examId, file: same }, otherToken)
    want(other.status === 403, `${action} GV khác → 403`, String(other.status))
  }
  const noId = await xlsxCall('xlsx-preview', { examId: 'khong-phai-uuid', file: same }, token)
  want(noId.status === 400, 'examId sai → 400', String(noId.status))

  console.log('\n══ file y DB ══')
  {
    const r = await xlsxCall('xlsx-preview', { examId, file: same }, token)
    want(r.status === 200 && r.json?.ok === true, 'preview ok', String(r.status))
    want(r.json?.totals.questions === 0 && r.json?.totals.groups === 0, 'totals 0/0')
    want(r.json?.guard.changedCells === 0 && r.json?.guard.blocked === false, 'guard 0')
    const blank = await xlsxCall('xlsx-preview', { examId, file: await xlsxOf(blankMedia) }, token)
    want(blank.json?.ok === true && blank.json?.totals.questions === 0, 'cột media để trống → vẫn OK, 0 đổi')
  }

  console.log('\n══ 200 giải thích dài (~1 MB payload RPC) ══')
  let firstHash = ''
  const bigFile = await xlsxOf(blankMedia, withExplanations('v1'))
  {
    const p = await xlsxCall('xlsx-preview', { examId, file: bigFile }, token)
    want(p.json?.totals.questions === 200 && p.json?.counts.explanation.changed === 200, 'preview: 200 câu', JSON.stringify(p.json?.totals))
    want(p.json?.guard.blocked === false && p.json?.answerChanges.length === 0, 'không chặn, không đổi đáp án')
    want(p.json?.submittedAttempts === 0, 'không đổi đáp án → không đếm lượt')
    want(JSON.stringify(p.json).length < 60_000, 'response preview nhỏ', String(p.text.length))
    firstHash = p.json?.diffHash
    const a = await xlsxCall('xlsx-apply', { examId, file: bigFile, diffHash: firstHash }, token)
    want(a.status === 200 && a.json?.questionsUpdated === 200 && a.json?.groupsUpdated === 0, 'apply → 200/200', a.text.slice(0, 100))
    const after = await snapshot(examId)
    want(after.questions.every((q) => String(q.explanation).startsWith(`v1 ${q.question_no}:`)), 'DB có giải thích mới')
    want(mediaOf(after) === mediaBefore, 'audio_url/image_url không đổi')
    want((await attemptChecksum(examId)) === attemptsBefore, 'checksum lượt làm không đổi')
    const again = await xlsxCall('xlsx-apply', { examId, file: bigFile, diffHash: firstHash }, token)
    want(again.status === 200 && again.json?.questionsUpdated === 0, 'apply lại cùng file → 0/0 (bấm đúp vô hại)')
  }

  console.log('\n══ stale_preview ══')
  {
    const file2 = await xlsxOf(blankMedia, withExplanations('v2'))
    const p = await xlsxCall('xlsx-preview', { examId, file: file2 }, token)
    const victim = (await snapshot(examId)).questions[10]
    await admin.from('questions').update({ explanation: 'admin vừa sửa' }).eq('id', victim.id)
    const a = await xlsxCall('xlsx-apply', { examId, file: file2, diffHash: p.json?.diffHash }, token)
    want(a.status === 409 && a.json?.error === 'stale_preview', 'apply hash cũ → 409', String(a.status))
    const now = (await snapshot(examId)).questions[10]
    want(now.explanation === 'admin vừa sửa', 'DB giữ bản admin vừa sửa')
    const miss = await xlsxCall('xlsx-apply', { examId, file: file2 }, token)
    want(miss.status === 409, 'thiếu diffHash → 409', String(miss.status))
  }

  console.log('\n══ nhầm đề / sai cấu trúc / sai file ══')
  {
    const other = (wb: ParsedWorkbook) => {
      for (const q of wb.questions) if ((q.questionNo as number) >= 32) {
        q.questionText = `đề khác ${q.questionNo}`; q.optA = 'xx a'; q.optB = 'xx b'; q.optC = 'xx c'
        if (q.optD !== null) q.optD = 'xx d'
      }
      for (const g of wb.groups) { if (g.transcript !== null) g.transcript = `khác ${g.groupKey}` }
    }
    const f = await xlsxOf(other)
    const snap = JSON.stringify(await snapshot(examId))
    const p = await xlsxCall('xlsx-preview', { examId, file: f }, token)
    want(p.json?.guard.blocked === true, 'preview: guard.blocked', JSON.stringify(p.json?.guard))
    const a = await xlsxCall('xlsx-apply', { examId, file: f, diffHash: p.json?.diffHash }, token)
    want(a.status === 422 && a.json?.error === 'wrong_file', 'apply → 422 wrong_file', String(a.status))
    want(JSON.stringify(await snapshot(examId)) === snap, 'DB không đổi')

    const moved = fixture()
    const q148 = moved.questions.find((q) => q.questionNo === 148)!
    q148.groupKey = moved.groups.filter((g) => g.part === 7)[1].groupKey
    const s = await xlsxCall('xlsx-preview', { examId, file: await fixtureToXlsx(moved) }, token)
    want(s.json?.ok === false && s.json?.stage === 'structure', 'lệch cấu trúc → stage structure')
    want(s.json?.issues[0].row === q148.excelRow && s.json?.issues[0].sheet === 'Questions', 'kèm đúng số dòng', JSON.stringify(s.json?.issues[0]))
    const sa = await xlsxCall('xlsx-apply', { examId, file: await fixtureToXlsx(moved), diffHash: 'x' }, token)
    want(sa.status === 400 && sa.json?.error === 'structure_mismatch', 'apply → 400 structure_mismatch')

    const bad = fixture()
    bad.questions[50].answerCheck = bad.questions[50].answer === 'A' ? 'B' : 'A'
    const w = await xlsxCall('xlsx-preview', { examId, file: await fixtureToXlsx(bad) }, token)
    want(w.json?.stage === 'workbook' && /ĐÁP ÁN LỆCH/.test(w.json?.issuesText), 'answer ≠ answer_check → stage workbook')
    const wa = await xlsxCall('xlsx-apply', { examId, file: await fixtureToXlsx(bad), diffHash: 'x' }, token)
    want(wa.status === 400 && wa.json?.error === 'invalid_workbook', 'apply → 400 invalid_workbook')

    const junk = await xlsxCall('xlsx-preview', { examId, file: 'day khong phai xlsx' }, token)
    want(junk.status === 400 && junk.json?.error === 'bad_file', 'file rác → 400 bad_file', String(junk.status))
    // 1 byte over reaches the file.size check; 128 KB over is stopped earlier by content-length.
    for (const over of [1, 128 * 1024]) {
      const huge = await xlsxCall('xlsx-preview', { examId, file: new Uint8Array(5 * 1024 * 1024 + over) }, token)
      want(huge.status === 413, `file 5 MB + ${over} byte → 413`, String(huge.status))
    }
    const nofile = await xlsxCall('xlsx-preview', { examId }, token)
    want(nofile.status === 400, 'thiếu file → 400', String(nofile.status))
  }

  console.log('\n══ đổi đáp án + transcript ══')
  {
    const edit = (wb: ParsedWorkbook) => {
      const q = wb.questions.find((x) => x.questionNo === 32)!
      q.answer = 'D'; q.answerCheck = 'D'
      wb.groups.find((g) => g.part === 3 && g.order === 0)!.transcript = 'Hoàn toàn khác'
    }
    const file = await xlsxOf(blankMedia, edit, withExplanations('v1'))
    const p = await xlsxCall('xlsx-preview', { examId, file }, token)
    const ac = p.json?.answerChanges
    want(ac?.length === 1 && ac[0].questionNo === 32 && ac[0].after === 'D', 'answerChanges câu 32', JSON.stringify(ac))
    want(p.json?.submittedAttempts >= 1, 'submittedAttempts ≥ 1', String(p.json?.submittedAttempts))
    want(p.json?.transcriptChanges[0]?.effect === 'template-drift', 'transcript có mẫu → template-drift', JSON.stringify(p.json?.transcriptChanges))
    const a = await xlsxCall('xlsx-apply', { examId, file, diffHash: p.json?.diffHash }, token)
    want(a.status === 200 && a.json?.groupsUpdated === 1, 'apply ok', a.text.slice(0, 100))
    const after = await snapshot(examId)
    want(after.questions.find((q) => q.question_no === 32)?.correct_answer === 'D', 'correct_answer đã đổi')
    want(after.groups.find((g) => g.id === tplGroup.id)?.dictation_template === template, 'dictation_template y nguyên')
    want((await attemptChecksum(examId)) === attemptsBefore, 'is_correct và lượt làm y nguyên')
  }
} finally {
  if (examId) await cleanup(examId, studentId)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exitCode = h.summary('edit-exam xlsx update đúng')
