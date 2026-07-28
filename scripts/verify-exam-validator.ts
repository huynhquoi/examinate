/**
 * Test validator nhập đề.
 *
 * Pattern: một đề 200 câu HỢP LỆ làm baseline, mỗi case tiêm đúng MỘT lỗi rồi
 * kỳ vọng validator bắt được — kèm kiểm baseline sạch, vì một validator báo lỗi
 * mọi thứ thì vô dụng ngang validator không báo gì.
 *
 * Chạy: npm run verify:exam-validator
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { validateExam } from './lib/exam-import/validate-exam.ts'
import type { ParsedWorkbook } from './lib/exam-import/exam-import-types.ts'

// ── Thư mục media giả ───────────────────────────────────────────────────────
const mediaDir = join(tmpdir(), `examinate-validator-test-${process.pid}`)
rmSync(mediaDir, { recursive: true, force: true })
mkdirSync(mediaDir, { recursive: true })
for (const f of buildValidExamFixture().mediaFiles) {
  writeFileSync(join(mediaDir, f), 'x')
}

type Case = {
  name: string
  /** Sửa bản sao của baseline để tiêm lỗi. */
  break?: (wb: ParsedWorkbook) => void
  /** Chuỗi phải xuất hiện trong ít nhất một message. */
  expect: string | null
}

const CASES: Case[] = [
  { name: 'baseline 200 câu hợp lệ → KHÔNG lỗi', expect: null },

  { name: 'thiếu 1 câu',
    break: (wb) => { wb.questions = wb.questions.filter((q) => q.questionNo !== 77) },
    expect: 'thiếu 1 câu: 77' },

  { name: 'trùng số câu',
    break: (wb) => { wb.questions[5].questionNo = wb.questions[4].questionNo },
    expect: 'trùng với dòng' },

  { name: 'số câu ngoài dải 1-200',
    break: (wb) => { wb.questions[0].questionNo = 201 },
    expect: 'ngoài dải 1–200' },

  { name: 'ĐÁP ÁN LỆCH giữa answer và answer_check',
    break: (wb) => { wb.questions[42].answerCheck = wb.questions[42].answer === 'A' ? 'B' : 'A' },
    expect: 'ĐÁP ÁN LỆCH' },

  { name: 'answer_check rỗng',
    break: (wb) => { wb.questions[10].answerCheck = null },
    expect: 'answer_check rỗng' },

  { name: 'Part 2 đáp án là D',
    break: (wb) => {
      const q = wb.questions.find((x) => x.questionNo === 10)!
      q.answer = 'D'; q.answerCheck = 'D'
    },
    expect: 'không hợp lệ với Part 2' },

  { name: 'Part 2 có opt_d',
    break: (wb) => { wb.questions.find((x) => x.questionNo === 10)!.optD = 'D thừa' },
    expect: 'chỉ có 3 đáp án nhưng opt_d có nội dung' },

  { name: 'Part 5 thiếu opt_d',
    break: (wb) => { wb.questions.find((x) => x.questionNo === 105)!.optD = null },
    expect: 'opt_d rỗng' },

  { name: 'group_key trùng',
    break: (wb) => { wb.groups[3].groupKey = wb.groups[2].groupKey },
    expect: 'trùng với dòng' },

  { name: 'câu trỏ tới group không tồn tại',
    break: (wb) => { wb.questions[0].groupKey = 'G999' },
    expect: 'không có ở sheet Groups' },

  { name: 'group khai sai part',
    break: (wb) => { wb.groups.find((g) => g.part === 5)!.part = 3 },
    expect: 'nhưng số câu của group thuộc Part 5' },

  { name: 'order trùng trong cùng part',
    break: (wb) => {
      const inPart5 = wb.groups.filter((g) => g.part === 5)
      inPart5[1].order = inPart5[0].order
    },
    expect: 'đã có order' },

  { name: 'Part 1 thiếu image_file',
    break: (wb) => { wb.groups.find((g) => g.part === 1)!.imageFile = null },
    expect: 'Part 1 bắt buộc có image_file' },

  { name: 'Part 3 thiếu audio_file',
    break: (wb) => { wb.groups.find((g) => g.part === 3)!.audioFile = null },
    expect: 'Part 3 bắt buộc có audio_file' },

  { name: 'Part 5 lại có audio_file (nhập lẫn dòng)',
    break: (wb) => { wb.groups.find((g) => g.part === 5)!.audioFile = 'part1.mp3' },
    expect: 'không dùng audio nhưng audio_file' },

  { name: 'file media không tồn tại trên đĩa',
    break: (wb) => { wb.groups.find((g) => g.part === 3)!.audioFile = 'khong-co.mp3' },
    expect: 'không tồn tại trong' },

  { name: 'passage lệch ô (passage_1 rỗng, passage_2 có)',
    break: (wb) => {
      const g = wb.groups.find((x) => x.part === 7)!
      g.passageCells = [null, 'Nội dung', null]
    },
    expect: 'nhập lệch ô' },

  { name: 'Part 6 thiếu passage',
    break: (wb) => { wb.groups.find((g) => g.part === 6)!.passageCells = [null, null, null] },
    expect: 'Part 6 bắt buộc có passage' },

  { name: 'Part 7 không có cả passage lẫn ảnh',
    break: (wb) => {
      const g = wb.groups.find((x) => x.part === 7)!
      g.passageCells = [null, null, null]; g.imageFile = null
    },
    expect: 'phải có passage hoặc image_file' },

  { name: 'group không có câu nào trỏ tới',
    break: (wb) => {
      const g = wb.groups.find((x) => x.part === 5)!
      wb.questions = wb.questions.filter((q) => q.groupKey !== g.groupKey)
    },
    expect: 'không có câu hỏi nào trỏ tới' },

  { name: 'Part 3 khai 2 file audio khác nhau',
    break: (wb) => {
      const p3 = wb.groups.filter((g) => g.part === 3)
      p3[5].audioFile = 'part3-phan-hai.mp3'
    },
    expect: 'file audio khác nhau' },

  { name: 'sai số group một part',
    break: (wb) => {
      // Gộp 2 group Part 3 làm 1 → còn 12 group thay vì 13.
      const p3 = wb.groups.filter((g) => g.part === 3)
      const [keep, drop] = [p3[0].groupKey, p3[1].groupKey]
      for (const q of wb.questions) if (q.groupKey === drop) q.groupKey = keep
      wb.groups = wb.groups.filter((g) => g.groupKey !== drop)
    },
    expect: 'group, cần 13' },
]

// ── Chạy ────────────────────────────────────────────────────────────────────
let failed = 0
for (const c of CASES) {
  const base = buildValidExamFixture()
  const wb: ParsedWorkbook = { groups: base.groups, questions: base.questions }
  c.break?.(wb)

  const issues = validateExam(wb, { mediaDir })
  const messages = issues.map((i) => i.message).join(' | ')

  let ok: boolean
  let detail: string
  if (c.expect === null) {
    ok = issues.length === 0
    detail = ok ? '0 lỗi' : `${issues.length} lỗi: ${messages.slice(0, 150)}`
  } else {
    ok = messages.includes(c.expect)
    detail = ok ? `bắt đúng: "${c.expect}"` : `KHÔNG thấy "${c.expect}" — nhận: ${messages.slice(0, 150) || '(0 lỗi)'}`
  }
  if (!ok) failed++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${c.name}`)
  if (!ok) console.log(`        ${detail}`)
}

rmSync(mediaDir, { recursive: true, force: true })
console.log(failed ? `\n✗ ${failed}/${CASES.length} case FAIL\n` : `\n✓ ${CASES.length}/${CASES.length} case đúng\n`)
process.exit(failed ? 1 : 0)
