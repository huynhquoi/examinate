import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import type { ParsedWorkbook } from './lib/exam-import/exam-import-types.ts'
import { validateExam } from './lib/exam-import/validate-exam.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { excerpt, hashUpdatePlan, planUpdate } from '../supabase/functions/edit-exam/xlsx-update-diff.ts'
import { measureWrongFile, WRONG_FILE_MAX_CHANGED_RATIO } from '../supabase/functions/edit-exam/xlsx-update-guard.ts'
import { matchStructure } from '../supabase/functions/edit-exam/xlsx-update-match.ts'
import type { DbExamContent, MatchedPairs } from '../supabase/functions/edit-exam/xlsx-update-types.ts'

const h = makeHarness()
const want = h.want

const fresh = (): ParsedWorkbook => {
  const fx = buildValidExamFixture()
  return { groups: fx.groups, questions: fx.questions }
}

// Fake DB that mirrors the fixture, with stable fake ids.
function dbFrom(wb: ParsedWorkbook): DbExamContent {
  const idOf = (key: string) => `g-${key}`
  return {
    groups: wb.groups.map((g) => ({
      id: idOf(g.groupKey),
      part: g.part as number,
      order_index: g.order as number,
      image_url: null,
      passages: g.passageCells.filter((p): p is string => p !== null),
      transcript: g.transcript,
      dictation_template: null,
    })),
    questions: wb.questions.map((q) => ({
      id: `q-${q.questionNo}`,
      group_id: idOf(q.groupKey),
      question_no: q.questionNo as number,
      question_text: q.questionText,
      option_a: q.optA,
      option_b: q.optB,
      option_c: q.optC,
      option_d: q.optD,
      correct_answer: q.answer as string,
      explanation: q.explanation,
    })),
  }
}

function pairsOf(file: ParsedWorkbook, db: DbExamContent): MatchedPairs {
  const m = matchStructure(file, db)
  if (!m.ok) throw new Error(`match lỗi: ${m.issues.map((i) => i.message).join(' | ')}`)
  return m.pairs
}

const run = async (mutate: (wb: ParsedWorkbook) => void, tweakDb?: (db: DbExamContent) => void) => {
  const db = dbFrom(fresh())
  tweakDb?.(db)
  const file = fresh()
  mutate(file)
  const pairs = pairsOf(file, db)
  const plan = planUpdate(pairs)
  return { plan, guard: measureWrongFile(pairs), db, hash: await hashUpdatePlan('exam-1', plan) }
}

const longVi = (n: number) => `Câu ${n}: ` + 'Giải thích dài giả lập, dịch nghĩa và từ vựng. '.repeat(55)

console.log('\n══ file = DB ══')
{
  const a = await run(() => {})
  want(a.plan.questions.length === 0 && a.plan.groups.length === 0, '0 hàng ghi')
  want(a.guard.changedCells === 0 && a.guard.comparedCells > 0, 'guard 0 ô khác', `${a.guard.comparedCells} ô`)
  const b = await run(() => {})
  want(a.hash === b.hash, 'hash ổn định qua 2 lần gọi')
}

console.log('\n══ 200 giải thích dài ══')
{
  const r = await run((wb) => { for (const q of wb.questions) q.explanation = longVi(q.questionNo as number) })
  want(r.plan.questions.length === 200, 'ghi 200 câu', String(r.plan.questions.length))
  want(r.plan.counts.explanation.changed === 200, 'counts.explanation.changed = 200')
  want(r.guard.changedCells === 0 && !r.guard.blocked, 'guard 0, không chặn')
  want(r.plan.answerChanges.length === 0 && r.plan.transcriptChanges.length === 0, 'không có cảnh báo')
  want(r.plan.groups.length === 0, 'không ghi nhóm nào')
  want(r.plan.explanationExamples.length === 3 && r.plan.explanationExamples[0].questionNo === 1, '3 ví dụ theo question_no')
  const w = r.plan.questions[0]
  want(w.correct_answer === 'B' && w.option_a === null, 'ghi đủ trường từ FILE (đáp án, option)', `${w.correct_answer}`)
}

console.log('\n══ trống / khoảng trắng ══')
{
  const r = await run((wb) => { wb.questions.find((q) => q.questionNo === 40)!.explanation = null })
  want(r.plan.counts.explanation.cleared === 1 && r.plan.counts.explanation.changed === 1, 'giải thích trống → cleared')
  const ws = await run(
    (wb) => { wb.questions[9].explanation = `  ${wb.questions[9].explanation}\r\n` },
    (db) => { db.questions[9].explanation = `${db.questions[9].explanation}` },
  )
  want(ws.plan.questions.length === 0, 'chỉ khác khoảng trắng/CRLF → 0 hàng')
  const crlf = await run(
    (wb) => { wb.groups.find((g) => g.part === 3)!.transcript = 'a\r\nb' },
    (db) => { db.groups.find((g) => g.part === 3)!.transcript = 'a\nb' },
  )
  want(crlf.plan.groups.length === 0, 'CRLF trong transcript → 0 hàng')
}

console.log('\n══ guard: dấu câu / hoa thường không tính ══')
{
  const r = await run((wb) => {
    for (const q of wb.questions.filter((x) => (x.questionNo as number) >= 32).slice(0, 50)) {
      q.questionText = `CÂU  ${q.questionNo}!`
    }
  })
  want(r.plan.questions.length === 50, '50 câu vẫn được ghi', String(r.plan.questions.length))
  want(r.guard.changedCells === 0, 'guard changedCells = 0', String(r.guard.changedCells))
}

console.log('\n══ đổi đáp án ══')
{
  const r = await run((wb) => {
    const q = wb.questions.find((x) => x.questionNo === 105)!
    q.answer = 'B'; q.answerCheck = 'B'
  })
  const c = r.plan.answerChanges
  want(c.length === 1 && c[0].questionNo === 105 && c[0].before === 'A' && c[0].after === 'B', 'answerChanges đúng trước/sau', JSON.stringify(c))
  want(r.plan.counts.correctAnswer === 1, 'counts.correctAnswer = 1')
}

console.log('\n══ transcript: 4 loại cảnh báo ══')
{
  const effect = async (mutate: (wb: ParsedWorkbook) => void, template: string | null) => {
    const r = await run(mutate, (db) => { db.groups.find((g) => g.part === 3 && g.order_index === 0)!.dictation_template = template })
    return r.plan.transcriptChanges.map((t) => t.effect)
  }
  const setT = (t: string | null) => (wb: ParsedWorkbook) => { wb.groups.find((g) => g.part === 3 && g.order === 0)!.transcript = t }
  want((await effect(setT('New talk here'), null)).join() === 'auto', 'không mẫu → auto')
  want((await effect(setT('New talk here'), 'New [talk] here')).join() === 'template-kept', 'mẫu khớp → template-kept')
  want((await effect(setT('New talk here'), 'Old [speech] text')).join() === 'template-drift', 'mẫu lệch → template-drift')
  want((await effect(setT(null), 'Old [speech] text')).join() === 'removed', 'xoá trắng → removed')
  const r = await run(setT('Another'))
  want(r.plan.counts.transcript.changed === 1 && r.plan.groups[0]?.transcript === 'Another', 'ghi transcript từ file')
  const label = r.plan.transcriptChanges[0].label
  want(/^Part 3 · câu 32–34$/.test(label), 'label nhóm Part 3', label)
}

console.log('\n══ guard: thay đề khác ══')
{
  const cells = (wb: ParsedWorkbook) => {
    const out: (() => void)[] = []
    let n = 0
    for (const q of wb.questions.filter((x) => (x.questionNo as number) >= 32)) {
      out.push(() => { q.questionText = `khác ${n++} qq` })
      for (const k of ['optA', 'optB', 'optC', 'optD'] as const) if (q[k] !== null) out.push(() => { q[k] = `khác ${n++} qq` })
    }
    for (const g of wb.groups) {
      if (g.passageCells.some((p) => p !== null)) out.push(() => { g.passageCells = [`khác ${n++} qq`, null, null] })
      if (g.transcript !== null) out.push(() => { g.transcript = `khác ${n++} qq` })
    }
    return out
  }
  const all = await run((wb) => cells(wb).forEach((f) => f()))
  want(all.guard.blocked && all.guard.ratio > 0.99, 'thay mọi ô → blocked', all.guard.ratio.toFixed(3))
  const total = all.guard.comparedCells
  const edge = Math.floor(total * WRONG_FILE_MAX_CHANGED_RATIO)
  const at = await run((wb) => cells(wb).slice(0, edge).forEach((f) => f()))
  want(at.guard.changedCells === edge && !at.guard.blocked, `đúng ${edge}/${total} ô → không chặn`)
  const over = await run((wb) => cells(wb).slice(0, edge + 1).forEach((f) => f()))
  want(over.guard.blocked, `${edge + 1}/${total} ô → chặn`)
}

console.log('\n══ khớp cấu trúc ══')
{
  const db = dbFrom(fresh())
  const wb = fresh()
  const q148 = wb.questions.find((q) => q.questionNo === 148)!
  q148.groupKey = wb.groups.filter((g) => g.part === 7)[1].groupKey
  want(validateExam(wb, { media: null, ignoreMediaColumns: true }).length === 0, 'file chuyển câu 148 vẫn qua validator')
  const m = matchStructure(wb, db)
  const issue = !m.ok ? m.issues[0] : undefined
  want(!m.ok && issue?.sheet === 'Questions' && issue.row === q148.excelRow && /câu 148/.test(issue.message), 'câu 148 → issue Questions đúng dòng', issue?.message)

  const shifted = fresh()
  for (const g of shifted.groups.filter((x) => x.part === 5)) g.order = (g.order as number) + 1
  const s = matchStructure(shifted, db)
  want(!s.ok && s.issues.some((i) => i.sheet === 'Groups' && i.row !== null), 'tăng order Part 5 → issue Groups')
  want(!s.ok && s.issues.some((i) => i.sheet === '(tổng thể)'), 'và nhóm DB thiếu → (tổng thể)')

  const extra = dbFrom(fresh())
  extra.groups.push({ id: 'g-extra', part: 5, order_index: 99, image_url: null, passages: [], transcript: null, dictation_template: null })
  const e = matchStructure(fresh(), extra)
  want(!e.ok && e.issues.length === 1 && e.issues[0].sheet === '(tổng thể)' && /Part 5 order 99/.test(e.issues[0].message), 'DB có nhóm file không có → (tổng thể)')
}

console.log('\n══ Part 7 không passage ══')
{
  const noPassage = (wb: ParsedWorkbook) => { wb.groups.find((g) => g.part === 7)!.passageCells = [null, null, null] }
  const withImg = dbFrom(fresh())
  withImg.groups.find((g) => g.part === 7)!.image_url = 'exam/p7.png'
  const f1 = fresh(); noPassage(f1)
  want(matchStructure(f1, withImg).ok, 'DB có image_url → OK')
  const f2 = fresh(); noPassage(f2)
  const r2 = matchStructure(f2, dbFrom(fresh()))
  want(!r2.ok && r2.issues[0].sheet === 'Groups', 'DB không ảnh → issue Groups')
}

console.log('\n══ diffHash ══')
{
  const mutate = (wb: ParsedWorkbook) => { for (const q of wb.questions) q.explanation = `mới ${q.questionNo}` }
  const a = await run(mutate)
  const b = await run(mutate, (db) => { db.questions[3].explanation = 'ai đó vừa sửa' })
  want(a.hash !== b.hash, 'giá trị cũ trong DB đổi → hash đổi')
  const c = await run((wb) => { for (const q of wb.questions) q.explanation = `khác ${q.questionNo}` })
  want(a.hash !== c.hash, 'file khác → hash khác')
  const sameRows = await hashUpdatePlan('exam-2', a.plan)
  want(sameRows !== a.hash, 'examId khác → hash khác')
}

console.log('\n══ excerpt ══')
{
  const base = 'lorem ipsum dolor '.repeat(120)
  const typo = `${base.slice(0, 1000)}XX${base.slice(1002)}`
  const e = excerpt(base, typo)
  want(base.length >= 2000 && e.before.length <= 240 && e.after.length <= 240, 'cửa sổ ≤ 240 ký tự')
  want(e.after.includes('XX') && !e.before.includes('XX'), 'cửa sổ chứa chỗ khác')
  want(e.before.startsWith('…') && e.before.endsWith('…'), 'có … hai đầu')
  const s = excerpt('abc', 'abd')
  want(s.before === 'abc' && s.after === 'abd', 'đoạn ngắn giữ nguyên')
  const pre = excerpt('abc', 'abcdef')
  want(pre.before === 'abc' && pre.after === 'abcdef', 'một bên là tiền tố của bên kia')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('logic cập nhật đề từ excel đúng'))
