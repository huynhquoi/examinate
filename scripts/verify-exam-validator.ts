/**
 * Test validator nhập đề.
 *
 * Pattern: một đề 200 câu HỢP LỆ làm baseline, mỗi case tiêm đúng MỘT lỗi rồi
 * kỳ vọng validator bắt được — kèm kiểm baseline sạch, vì một validator báo lỗi
 * mọi thứ thì vô dụng ngang validator không báo gì.
 *
 * Chạy: npm run verify:exam-validator
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildValidExamFixture } from './lib/exam-import/build-valid-exam-fixture.ts'
import { validateExam } from './lib/exam-import/validate-exam.ts'
import type { ParsedWorkbook } from './lib/exam-import/exam-import-types.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

// ── Thư mục media giả ───────────────────────────────────────────────────────
const mediaDir = join(tmpdir(), `examinate-validator-test-${process.pid}`)
rmSync(mediaDir, { recursive: true, force: true })
mkdirSync(mediaDir, { recursive: true })
for (const f of buildValidExamFixture().mediaFiles) {
  writeFileSync(join(mediaDir, f), 'x')
}
// Đuôi ngoài allow-list, nhưng TỒN TẠI trên đĩa — để case H4 kiểm đúng luật đuôi
// file chứ không vô tình pass vì luật "file không tồn tại".
writeFileSync(join(mediaDir, 'part3.wav'), 'x')
// Ảnh dùng cho các case M9a–M9d (ảnh được phép ở mọi part).
writeFileSync(join(mediaDir, 'p3-graphic.png'), 'x')

const mediaProbe = { exists: (f: string) => existsSync(join(mediaDir, f)), where: `${mediaDir}/` }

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

  { name: 'Part 6 không có cả passage lẫn ảnh',
    break: (wb) => { wb.groups.find((g) => g.part === 6)!.passageCells = [null, null, null] },
    expect: 'Part 6 phải có passage hoặc image_file' },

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

  // Luật ĐẢO CHIỀU so với bản trước: audio là một file mỗi group, nên hai group dùng
  // chung một file mới là lỗi. Lỗi thực tế: GV copy `p1-q1.mp3` xuống cả 6 dòng Part 1.
  { name: 'hai group Listening dùng CHUNG một file audio',
    break: (wb) => {
      const p3 = wb.groups.filter((g) => g.part === 3)
      p3[5].audioFile = p3[0].audioFile
    },
    expect: 'phải có file audio RIÊNG' },

  { name: 'sai số group một part',
    break: (wb) => {
      // Gộp 2 group Part 3 làm 1 → còn 12 group thay vì 13.
      const p3 = wb.groups.filter((g) => g.part === 3)
      const [keep, drop] = [p3[0].groupKey, p3[1].groupKey]
      for (const q of wb.questions) if (q.groupKey === drop) q.groupKey = keep
      wb.groups = wb.groups.filter((g) => g.groupKey !== drop)
    },
    expect: 'group, cần 13' },

  // ── Ba luật thêm sau bản review 01–05 ────────────────────────────────────
  //
  // H4: đuôi file phải bị bắt Ở ĐÂY, không phải lúc upload. File `.wav` TỒN TẠI
  // trên đĩa (xem setup) — nếu không thì case này pass vì "không tồn tại" và
  // chẳng kiểm gì về đuôi.
  { name: 'H4: đuôi file ngoài allow-list (file CÓ tồn tại)',
    break: (wb) => { wb.groups.find((g) => g.part === 3)!.audioFile = 'part3.wav' },
    expect: 'không được phép' },

  // M10: DB có `check (order_index >= 0)`. Không kiểm ở validator thì lỗi rơi
  // xuống Postgres và mất số dòng Excel.
  { name: 'M10: order âm',
    break: (wb) => { wb.groups.find((g) => g.part === 5)!.order = -1 },
    expect: 'phải >= 0' },

  // ── ẢNH ĐƯỢC PHÉP Ở MỌI PART ──────────────────────────────────────────────
  //
  // Từng có luật ngược lại ("part không bắt buộc ảnh thì cấm có ảnh") và nó SAI với
  // TOEIC thật: Part 3/4 mấy câu cuối có graphic, Part 6/7 layout mang nghĩa thì
  // crop ảnh. Luật đó từ chối một đề 200 câu HỢP LỆ. Bốn case dưới là đối chứng
  // chặn ai đó thêm lại nó.
  { name: 'M9a: ảnh ở Part 3 (câu "Look at the graphic") → HỢP LỆ',
    break: (wb) => { wb.groups.find((g) => g.part === 3)!.imageFile = 'p3-graphic.png' },
    expect: null },

  { name: 'M9b: ảnh ở Part 4 → HỢP LỆ',
    break: (wb) => { wb.groups.find((g) => g.part === 4)!.imageFile = 'p3-graphic.png' },
    expect: null },

  { name: 'M9c: ảnh ở Part 5 → HỢP LỆ',
    break: (wb) => { wb.groups.find((g) => g.part === 5)!.imageFile = 'p3-graphic.png' },
    expect: null },

  { name: 'M9d: Part 6 dùng ẢNH thay passage → HỢP LỆ',
    break: (wb) => {
      const g = wb.groups.find((x) => x.part === 6)!
      g.passageCells = [null, null, null]; g.imageFile = 'p3-graphic.png'
    },
    expect: null },
]

// ── Chạy ────────────────────────────────────────────────────────────────────
const h = makeHarness()

for (const c of CASES) {
  const base = buildValidExamFixture()
  const wb: ParsedWorkbook = { groups: base.groups, questions: base.questions }
  c.break?.(wb)

  const issues = validateExam(wb, { media: mediaProbe })
  const messages = issues.map((i) => i.message).join(' | ')

  if (c.expect === null) {
    h.want(issues.length === 0, c.name, issues.length === 0 ? '0 lỗi' : messages.slice(0, 150))
  } else {
    h.want(
      messages.includes(c.expect),
      c.name,
      messages.includes(c.expect) ? '' : `KHÔNG thấy "${c.expect}" — nhận: ${messages.slice(0, 150) || '(0 lỗi)'}`,
    )
  }
}

// ── Chế độ KHÔNG có đĩa (Edge Function của trang Nhập đề) ──────────────────
//
// `media: null` nghĩa là không kiểm được file tồn tại. Phải BỎ RIÊNG phép thử đó, và
// GIỮ mọi luật còn lại — bỏ luôn cả nhóm là trang web nhận được đề thiếu media.
console.log('\n══ media: null (không có đĩa) ══')
{
  const base = buildValidExamFixture()
  const wb: ParsedWorkbook = { groups: base.groups, questions: base.questions }
  wb.groups.find((g) => g.part === 3)!.audioFile = 'khong-co-tren-dia.mp3'
  const messages = validateExam(wb, { media: null })
    .map((i) => i.message)
    .join(' | ')
  h.want(!messages.includes('không tồn tại'), 'KHÔNG báo "file không tồn tại"', messages.slice(0, 90))
}
{
  // Đuôi file là luật về TÊN — kiểm được mà không cần đĩa.
  const base = buildValidExamFixture()
  const wb: ParsedWorkbook = { groups: base.groups, questions: base.questions }
  wb.groups.find((g) => g.part === 3)!.audioFile = 'part3.wav'
  const messages = validateExam(wb, { media: null }).map((i) => i.message).join(' | ')
  h.want(messages.includes('không được phép'), 'VẪN bắt đuôi file sai', messages.slice(0, 90))
}
{
  // "Part nào cần media" cũng là luật về khai báo — vẫn phải chạy. Đây chính là thứ
  // làm trang web từ chối đề có Listening: không có audio_file là lỗi.
  const base = buildValidExamFixture()
  const wb: ParsedWorkbook = { groups: base.groups, questions: base.questions }
  wb.groups.find((g) => g.part === 1)!.imageFile = null
  const messages = validateExam(wb, { media: null }).map((i) => i.message).join(' | ')
  h.want(messages.includes('Part 1 bắt buộc có image_file'), 'VẪN bắt part thiếu media')
}
{
  // ĐỐI CHỨNG: đề Reading-only KHÔNG media thì `media: null` phải cho qua sạch — đó là
  // đúng cái trang web nhập được.
  const readingOnly: ParsedWorkbook = (() => {
    const base = buildValidExamFixture()
    const groups = base.groups
      .filter((g) => g.part !== null && g.part >= 5)
      .map((g) => ({ ...g, imageFile: null }))
    const keys = new Set(groups.map((g) => g.groupKey))
    return { groups, questions: base.questions.filter((q) => keys.has(q.groupKey)) }
  })()
  const messages = validateExam(readingOnly, { media: null })
    .map((i) => i.message)
    .join(' | ')
  // Vẫn còn lỗi "thiếu câu 1-100" vì đề bị cắt — chỉ kiểm là KHÔNG có lỗi về media.
  h.want(
    !/audio_file|image_file|không tồn tại/.test(messages),
    'ĐỐI CHỨNG: đề Reading-only không có lỗi media nào',
    messages.slice(0, 90),
  )
}

console.log('\n══ harness tự kiểm ══')
h.want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

rmSync(mediaDir, { recursive: true, force: true })
process.exit(h.summary(`${CASES.length} case validator đúng`))
