/**
 * Test lõi đục lỗ transcript (`src/lib/dictation/blank-transcript.ts`) — thuần
 * Node, không DOM, không backend. Khuôn `verify-pdf-cutter.ts`.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Phép NỐI NGƯỢC: ghép mọi token lại phải ra ĐÚNG transcript gốc, từng ký
 *      tự — nhiều fixture khó (`\n`, `"`, số, `—`). LƯU Ý: phép nối ngược PASS bất
 *      kể tách câu đúng hay sai (hai nhánh regex tokenize phủ kín mọi ký tự bất
 *      biến với ranh giới câu) — nó KHÔNG bắt được lỗi tách câu, chỉ chứng minh
 *      không có ký tự nào bị nuốt mất.
 *   2. [Red Team #3] Fixture riêng viết tắt + số thập phân ("Mr.", "3.5 million",
 *      "a.m.") → tỉ lệ đục lỗ thực tế phải nằm trong 10–30%. Đối chứng bằng cách
 *      gọi `buildCloze(text, { rate: 1 })` để lấy TỔNG số từ đủ điều kiện `W` —
 *      con số này KHÔNG phụ thuộc tách câu đúng/sai (mọi từ đủ điều kiện đều bị
 *      đục ở rate=1, bất kể nó rơi vào câu/mảnh câu nào). Tách câu SAI (coi mọi
 *      dấu `.` là kết câu) nhân giả số câu → nhân giả số ô TỐI THIỂU/câu → tỉ lệ
 *      thực đo lệch khỏi khoảng — script `fixture-test4` (scratch, không commit)
 *      đã xác nhận: đúng ~16%, sai (mọi `.` là kết câu) ~36%, ra khỏi biên 30%.
 *   3. [Red Team #13 + phát hiện thật] Fixture nhãn người nói dạng "Man:"/"Woman:"
 *      VÀ fixture tag giọng đọc THẬT "M-Au"/"W-Br" (không dấu ':', phát hiện từ
 *      ảnh chụp học sinh dùng thử production) → không bao giờ bị chọn làm ô trống.
 *   4. Mọi bất biến khác của thuật toán: câu 0 từ đủ điều kiện → 0 ô (không hạ
 *      chuẩn), không đục stopword/từ <3 ký tự, `index` liên tục theo thứ tự xuất
 *      hiện, cùng seed → cùng kết quả, `normalizeAnswer`.
 *
 * Chạy: npm run verify:dictation-blanks
 */
import { buildCloze, DEFAULT_BLANK_RATE, normalizeAnswer } from '../src/lib/dictation/blank-transcript.ts'
import {
  clozeToMarkedText,
  countMarks,
  maskMarkedText,
  parseMarkedText,
  stripMarks,
  validateTemplate,
} from '../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../src/lib/dictation/resolve-dictation-cloze.ts'
import { seededRng } from '../src/lib/dictation/seeded-rng.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want

/** LCG cục bộ có seed — kết quả tái lập được, không phụ thuộc `Math.random`. */
function makeLcg(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function reconstruct(cloze: ReturnType<typeof buildCloze>): string {
  return cloze.tokens.map((t) => (t.kind === 'gap' ? t.text : t.word)).join('')
}

/** Cùng danh sách với `blank-transcript.ts` (phase-03.md) — dùng để KIỂM, không
 * phải để import (lib không export nó, đúng bề mặt tối thiểu). */
const STOPWORDS = new Set([
  'the', 'and', 'but', 'for', 'with', 'from', 'that', 'this', 'these', 'those',
  'they', 'them', 'their', 'there', 'here', 'you', 'your', 'our', 'his', 'her',
  'its', 'was', 'were', 'are', 'has', 'have', 'had', 'been', 'will', 'would',
  'can', 'could', 'should', 'not', 'all', 'any', 'one', 'two', 'out', 'get',
  'got', 'just', 'about', 'into', 'than', 'then', 'when', 'what', 'who', 'how',
  'why', 'now', 'some', 'more', 'very', 'also', 'too', 'yes', 'okay',
])

const FIXTURE_ROUNDTRIP = `The manager said, "We will finish the report by Friday — no exceptions."
Sales increased by 12.5 percent this quarter, and everyone celebrated quietly.
Customers praised the faster shipping times during the busy holiday season.`

// [Red Team #3] Mỗi câu có 2 viết tắt/số thập phân NẰM GIỮA câu (không phải đầu
// câu) — vị trí này khiến tách câu sai chia MỘT câu thật thành NHIỀU câu giả, mỗi
// mảnh vẫn còn đủ từ để bị ép tối thiểu 1 ô, nhân giả tổng số ô.
const FIXTURE_ABBREV = [
  'Mr. Carter and Mrs. Delgado met near the old station before noon.',
  'Sales rose by nearly 3.5 million dollars after the 9 a.m. announcement.',
  'Dr. Tran and Ms. Alvarez reviewed the updated proposal together yesterday.',
  'Workers at the St. Regis site finished loading before 2 p.m. sharply.',
  'The buyer offered 4.8 million and closed the deal before 6 p.m. today.',
  "Officials from Mr. Osei's office confirmed the 7.2 million budget increase.",
].join(' ')

// [Red Team #13] Nhãn người nói ngay đầu câu, theo sau bởi ':' — dạng giả định
// ban đầu (không phải dạng transcript ETS thật — xem FIXTURE_ACCENT_TAGS bên dưới).
const FIXTURE_SPEAKERS = `Man: Excuse me, do you know when the next train arrives?
Woman: Yes, it should arrive within a few minutes according to the posted schedule.
Narrator: Passengers gathered quietly near the platform entrance.`

// Phát hiện THẬT từ học sinh dùng thử (ảnh chụp `/dictation` production): tag
// giọng đọc thật trong transcript ETS là "M-Au"/"W-Br"/"M-Cn"/"W-Am"... — KHÔNG
// có dấu ':' theo sau, chỉ cách lời thoại bằng khoảng trắng. Luật loại trừ dựa
// vào ':' (FIXTURE_SPEAKERS ở trên) KHÔNG bắt được dạng này — cần fixture riêng.
const FIXTURE_ACCENT_TAGS = `M-Au  Hi, Maria. Were you able to start on the wedding cakes yet?
W-Br  Yes, I've started on the Anderson order. It's a little more complex than I thought it would be.
M-Cn  That's great. I heard the town government is planning to add bike lanes too.
W-Am  It's really convenient. My commute to work used to be an hour by bus.`

// Câu 1 có từ đủ điều kiện, câu 2 TOÀN stopword — kiểm "0 đủ điều kiện → 0 ô,
// không hạ chuẩn" một cách xác định (không phụ thuộc seed).
const FIXTURE_MIN_ONE_BLANK = 'Workers finished loading the shipment successfully. The one that was here.'

console.log('\n══ Phép nối ngược — từng ký tự, nhiều fixture khó ══')
{
  const fixtures = [
    ['FIXTURE_ROUNDTRIP (\\n, dấu ", số, —)', FIXTURE_ROUNDTRIP],
    ['FIXTURE_ABBREV (viết tắt + số thập phân)', FIXTURE_ABBREV],
    ['FIXTURE_SPEAKERS (nhãn người nói, dạng "Man:")', FIXTURE_SPEAKERS],
    ['FIXTURE_ACCENT_TAGS (tag giọng đọc thật "M-Au")', FIXTURE_ACCENT_TAGS],
    ['FIXTURE_MIN_ONE_BLANK', FIXTURE_MIN_ONE_BLANK],
  ] as const
  for (const [label, text] of fixtures) {
    const cloze = buildCloze(text, { rng: makeLcg(1) })
    check(reconstruct(cloze) === text, `${label}: nối token lại đúng bằng transcript gốc`)
  }
}

console.log('\n══ [Red Team #3] Tỉ lệ đục lỗ trên fixture viết tắt/số thập phân ══')
{
  // W = tổng số từ đủ điều kiện, KHÔNG phụ thuộc tách câu đúng/sai (rate=1 đục
  // hết mọi từ đủ điều kiện trong MỌI câu/mảnh câu, bất kể nhóm thế nào).
  const w = buildCloze(FIXTURE_ABBREV, { rate: 1, rng: makeLcg(1) }).blankCount
  check(w > 0, 'fixture có ít nhất một từ đủ điều kiện', String(w))

  for (const seed of [11, 22, 33]) {
    const cloze = buildCloze(FIXTURE_ABBREV, { rate: DEFAULT_BLANK_RATE, rng: makeLcg(seed) })
    const ratio = cloze.blankCount / w
    check(
      ratio >= 0.1 && ratio <= 0.3,
      `seed ${seed}: tỉ lệ đục lỗ nằm trong 10–30% (tách câu ĐÚNG mới đạt — tách sai đo được ~36%)`,
      `${cloze.blankCount}/${w} = ${(ratio * 100).toFixed(1)}%`,
    )
  }
}

console.log('\n══ [Red Team #13] Nhãn người nói không bao giờ bị đục ══')
{
  const labels = new Set(['man', 'woman', 'narrator'])
  for (const seed of [1, 2, 3, 4, 5]) {
    const cloze = buildCloze(FIXTURE_SPEAKERS, { rng: makeLcg(seed) })
    const blankedLabels = cloze.tokens.filter(
      (t) => t.kind === 'blank' && labels.has(t.word.toLowerCase()),
    )
    check(blankedLabels.length === 0, `seed ${seed}: không nhãn người nói nào bị đục`, JSON.stringify(blankedLabels))
  }
}

console.log('\n══ Tag giọng đọc thật ("M-Au", "W-Br"...) không bao giờ bị đục ══')
{
  const tagRe = /^[MW]-[A-Za-z]{2,4}$/
  for (const seed of [1, 2, 3, 4, 5]) {
    const cloze = buildCloze(FIXTURE_ACCENT_TAGS, { rng: makeLcg(seed) })
    const blankedTags = cloze.tokens.filter((t) => t.kind === 'blank' && tagRe.test(t.word))
    check(
      blankedTags.length === 0,
      `seed ${seed}: không tag giọng đọc nào ("M-Au", "W-Br"...) bị đục`,
      JSON.stringify(blankedTags),
    )
  }
}

console.log('\n══ Tỉ lệ đục lỗ chung nằm trong 10–30% ══')
{
  for (const seed of [1, 2, 3]) {
    const cloze = buildCloze(FIXTURE_ROUNDTRIP, { rng: makeLcg(seed) })
    const w = buildCloze(FIXTURE_ROUNDTRIP, { rate: 1, rng: makeLcg(1) }).blankCount
    const ratio = cloze.blankCount / w
    check(ratio >= 0.1 && ratio <= 0.3, `FIXTURE_ROUNDTRIP seed ${seed}: tỉ lệ trong 10–30%`, `${(ratio * 100).toFixed(1)}%`)
  }
}

console.log('\n══ Câu 0 từ đủ điều kiện → 0 ô (không hạ chuẩn) ══')
{
  const cloze = buildCloze(FIXTURE_MIN_ONE_BLANK, { rng: makeLcg(7) })
  check(cloze.blankCount === 1, 'đúng 1 ô: câu có 5 từ đủ điều kiện được 1 ô, câu toàn stopword được 0 ô', String(cloze.blankCount))
}

console.log('\n══ Không ô nào là stopword hoặc từ < 3 ký tự ══')
{
  const fixtures = [FIXTURE_ROUNDTRIP, FIXTURE_ABBREV, FIXTURE_SPEAKERS, FIXTURE_ACCENT_TAGS]
  for (const [i, text] of fixtures.entries()) {
    for (const seed of [1, 2, 3]) {
      const cloze = buildCloze(text, { rng: makeLcg(seed) })
      const bad = cloze.tokens.filter(
        (t) => t.kind === 'blank' && (t.word.length < 3 || STOPWORDS.has(t.word.toLowerCase())),
      )
      check(bad.length === 0, `fixture #${i} seed ${seed}: không có ô nào <3 ký tự hoặc stopword`, JSON.stringify(bad))
    }
  }
}

console.log('\n══ index liên tục 0..blankCount-1, theo thứ tự xuất hiện ══')
{
  const cloze = buildCloze(FIXTURE_ABBREV, { rng: makeLcg(4) })
  const indices = cloze.tokens.filter((t) => t.kind === 'blank').map((t) => t.index)
  const expected = indices.map((_, i) => i)
  check(
    indices.length === cloze.blankCount && indices.every((v, i) => v === expected[i]),
    'index tăng dần liên tục 0..blankCount-1',
    JSON.stringify(indices),
  )
}

console.log('\n══ Cùng seed → cùng kết quả; khác seed → khác bộ từ ══')
{
  const signature = (text: string, seed: number) =>
    JSON.stringify(
      buildCloze(text, { rng: makeLcg(seed) }).tokens.filter((t) => t.kind === 'blank'),
    )

  const a1 = signature(FIXTURE_ABBREV, 42)
  const a2 = signature(FIXTURE_ABBREV, 42)
  check(a1 === a2, 'cùng seed (42) trên cùng fixture → cùng kết quả hệt nhau')

  const variants = new Set([1, 2, 3, 4, 5].map((seed) => signature(FIXTURE_ABBREV, seed)))
  check(variants.size > 1, 'khác seed → ít nhất một bộ từ khác nhau', String(variants.size))
}

console.log('\n══ Transcript rỗng / chỉ dấu câu → blankCount = 0, không ném ══')
{
  const empty = buildCloze('')
  check(empty.blankCount === 0 && empty.tokens.length === 0, 'transcript rỗng → 0 ô, 0 token', String(empty.blankCount))

  const punctOnly = buildCloze('...!?')
  check(punctOnly.blankCount === 0, 'chỉ dấu câu → 0 ô', String(punctOnly.blankCount))
  check(reconstruct(punctOnly) === '...!?', 'chỉ dấu câu → nối ngược vẫn đúng')
}

console.log('\n══ normalizeAnswer (C2 — bỏ dấu câu, không phân biệt hoa/thường) ══')
{
  check(normalizeAnswer('  Hello ') === normalizeAnswer('hello'), 'trim + hạ chữ thường + gộp khoảng trắng')
  check(normalizeAnswer('  the   OFFICE  ') === 'the office', 'gộp nhiều khoảng trắng liên tiếp thành một')
  check(
    normalizeAnswer("don't") === normalizeAnswer('dont'),
    'C2: bỏ dấu câu — "don\'t" ≡ "dont" (đổi NGƯỢC so với bản phase 03 — có chủ đích)',
  )
  check(normalizeAnswer('U.S.') === normalizeAnswer('us'), 'C2: "U.S." ≡ "us"')
  check(normalizeAnswer('Hà Nội') === 'hà nội', 'giữ nguyên dấu tiếng Việt (chỉ hạ hoa/thường, không unaccent)')
}

console.log('\n══ seededRng — cùng seed → cùng dãy số, khác seed → khác dãy ══')
{
  const a1 = Array.from({ length: 5 }, () => seededRng('group-fixed-id')())
  const a2 = Array.from({ length: 5 }, () => seededRng('group-fixed-id')())
  check(JSON.stringify(a1) === JSON.stringify(a2), 'cùng chuỗi seed → cùng dãy 5 số')

  const b = Array.from({ length: 5 }, () => seededRng('group-khac-id')())
  check(JSON.stringify(a1) !== JSON.stringify(b), 'khác chuỗi seed → khác dãy số')

  check(
    a1.every((n) => n >= 0 && n < 1),
    'mọi số nằm trong [0, 1)',
  )
}

console.log('\n══ marked-text: parseMarkedText / clozeToMarkedText khứ hồi ══')
{
  const cloze = buildCloze(FIXTURE_ABBREV, { rng: makeLcg(9) })
  const markedText = clozeToMarkedText(cloze)
  const reparsed = parseMarkedText(markedText)

  const originalBlankWords = cloze.tokens.filter((t) => t.kind === 'blank').map((t) => t.word)
  const reparsedBlankWords = reparsed.filter((t) => t.kind === 'blank').map((t) => t.word)
  check(
    JSON.stringify(originalBlankWords) === JSON.stringify(reparsedBlankWords),
    'khứ hồi cloze → markedText → parse: đúng bộ từ bị đục, đúng thứ tự',
  )

  const reconstructed = reparsed.map((t) => (t.kind === 'text' ? t.text : t.word)).join('')
  check(
    reconstructed === FIXTURE_ABBREV,
    'khứ hồi: nối token đã parse lại đúng transcript gốc (dấu ngoặc chỉ là đánh dấu, không phải nội dung)',
    reconstructed,
  )

  check(
    countMarks(markedText) === cloze.blankCount,
    'countMarks(markedText) === blankCount của cloze gốc',
    String(countMarks(markedText)),
  )
}

console.log('\n══ marked-text: parseMarkedText đơn giản + stripMarks ══')
{
  const simple = 'The [meeting] was moved to [Friday].'
  const tokens = parseMarkedText(simple)
  const blanks = tokens.filter((t) => t.kind === 'blank')
  check(blanks.length === 2, 'đúng 2 ô', String(blanks.length))
  check(blanks[0]?.word === 'meeting' && blanks[1]?.word === 'Friday', 'đúng từ trong từng ô')
  check(blanks[0]?.index === 0 && blanks[1]?.index === 1, 'index liên tục 0, 1')
  check(
    stripMarks(simple) === 'The meeting was moved to Friday.',
    'stripMarks bỏ dấu ngoặc, giữ nguyên chữ bên trong',
    stripMarks(simple),
  )
}

console.log('\n══ validateTemplate — ngoặc cân, không lồng, không ô rỗng ══')
{
  check(validateTemplate('The [meeting] was moved.').length === 0, 'mẫu hợp lệ → không lỗi')
  check(validateTemplate('Không có ô nào cả.').length === 0, 'mẫu 0 ô vẫn hợp lệ về CÚ PHÁP (luật "phải có ≥1 ô" thuộc validate-group-edit)')
  check(validateTemplate('Thiếu ngoặc [đóng').length > 0, 'thiếu "]" → có lỗi')
  check(validateTemplate('Thừa ngoặc ]đóng').length > 0, 'thừa "]" không có "[" → có lỗi')
  check(validateTemplate('Lồng [nhau [sai] kìa].').length > 0, 'ngoặc lồng nhau → có lỗi')
  check(validateTemplate('Ô rỗng [] ở đây.').length > 0, 'ô "[]" rỗng → có lỗi')
  check(validateTemplate('Ô rỗng [   ] ở đây.').length > 0, 'ô chỉ có khoảng trắng → có lỗi (coi như rỗng)')
}

console.log('\n══ resolveMarkedText — GV đánh dấu ưu tiên hơn tự đục; ổn định qua nhiều lần gọi ══')
{
  const transcript = FIXTURE_ROUNDTRIP
  const groupId = 'group-cua-mot-doan-hoi-thoai'

  const r1 = resolveMarkedText({ transcript, template: null, groupId })
  const r2 = resolveMarkedText({ transcript, template: null, groupId })
  check(r1.blankSource === 'auto', 'chưa có template → blankSource = auto')
  check(r1.markedText === r2.markedText, 'CÙNG groupId → CÙNG markedText qua 2 lần gọi (KI3, tự đục cố định)')

  const other = resolveMarkedText({ transcript, template: null, groupId: 'group-khac-han' })
  check(other.markedText !== r1.markedText, 'groupId KHÁC → bộ ô khác (không phải luôn trùng nhau)')

  const teacherTemplate = 'The [manager] said the report is due.'
  const withTemplate = resolveMarkedText({ transcript, template: teacherTemplate, groupId })
  check(withTemplate.blankSource === 'teacher', 'có template GV (≥1 ô) → blankSource = teacher')
  check(withTemplate.markedText === teacherTemplate, 'có template GV → dùng NGUYÊN VĂN template, không tự đục')

  const emptyTemplate = resolveMarkedText({ transcript, template: 'khong co o nao', groupId })
  check(emptyTemplate.blankSource === 'auto', 'template 0 ô (chưa đánh dấu gì) → coi như CHƯA có, tự đục')
}

console.log('\n══ maskMarkedText — bản gửi lúc làm bài không lộ từ đáp án ══')
{
  const teacher = 'The [manager] said the [report] is due.'
  check(maskMarkedText(teacher) === 'The [] said the [] is due.', 'template GV: mọi `[từ]` thành `[]`', maskMarkedText(teacher))

  const auto = resolveMarkedText({ transcript: FIXTURE_ROUNDTRIP, template: null, groupId: 'g-mask' }).markedText
  const masked = maskMarkedText(auto)
  const trueBlanks = parseMarkedText(auto).filter((t) => t.kind === 'blank')
  const maskedBlanks = parseMarkedText(masked).filter((t) => t.kind === 'blank')
  check(trueBlanks.length > 0 && maskedBlanks.length === trueBlanks.length, 'tự đục: giữ ĐÚNG số ô', `${maskedBlanks.length}/${trueBlanks.length}`)
  check(maskedBlanks.every((t) => t.kind === 'blank' && t.word === ''), 'tự đục: không ô nào còn chữ')
  check(
    stripMarks(masked) === parseMarkedText(auto).map((t) => (t.kind === 'text' ? t.text : '')).join(''),
    'phần chữ NGOÀI ô giữ nguyên từng ký tự',
  )
  check(maskMarkedText('Open [bracket') === 'Open [bracket', 'ngoặc không đóng: giữ nguyên (không sập)')
}

console.log('\n══ Yêu cầu GV 2026-09-29: không đục đại từ/sở hữu, tên riêng; -ly xếp sau ══')
{
  const pronouns = 'She told him their plan. We gave her our keys. They said his car was theirs.'
  const cloze = buildCloze(pronouns, { rate: 1, rng: makeLcg(1) })
  const blanked = cloze.tokens.filter((t) => t.kind === 'blank').map((t) => t.word.toLowerCase())
  check(
    blanked.every((w) => ['told', 'plan', 'gave', 'keys', 'said', 'car'].includes(w)),
    'rate=1: chỉ đục danh/động từ, không đại từ/sở hữu nào',
    JSON.stringify(blanked),
  )

  const names = 'We met Maria in Tokyo on Friday. The Johnson report arrives soon.'
  const nameCloze = buildCloze(names, { rate: 1, rng: makeLcg(1) })
  const capital = nameCloze.tokens.filter((t) => t.kind === 'blank' && /^[A-Z]/.test(t.word))
  check(capital.length === 0, 'rate=1: không từ viết hoa nào (tên riêng, thứ, từ đầu câu) bị đục', JSON.stringify(capital))

  const contractions = "They're folding papers. We don't need it's box."
  const cCloze = buildCloze(contractions, { rate: 1, rng: makeLcg(1) })
  const cBlanked = cCloze.tokens.filter((t) => t.kind === 'blank').map((t) => t.word)
  check(!cBlanked.some((w) => /['’]/.test(w)), 'dạng rút gọn đại từ/trợ động từ không bị đục', JSON.stringify(cBlanked))

  for (const seed of [1, 2, 3, 4, 5]) {
    const ly = buildCloze('He quickly finished reports.', { rate: 0.4, rng: makeLcg(seed) })
    const words = ly.tokens.filter((t) => t.kind === 'blank').map((t) => t.word)
    check(!words.includes('quickly'), `seed ${seed}: câu còn từ khác thì không đục từ -ly`, JSON.stringify(words))
  }
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('lõi đục lỗ transcript đúng'))
