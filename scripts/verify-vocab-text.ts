import {
  charLength,
  isValidContext,
  isValidDeckName,
  isValidMeaning,
  isValidVocabWord,
  normalizeContextSentence,
  normalizeDeckName,
  normalizeMeaning,
  normalizeVocabWord,
} from '../src/lib/vocab/vocab-text.ts'
import { capturableWord, sentenceAround } from '../src/features/vocab/capture/selection-sentence.ts'
import { formatReviewInterval } from '../src/features/vocab/format-review-interval.ts'
import { highlightWord } from '../src/features/vocab/highlight-word.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const check = h.want
const eq = (actual: unknown, expected: unknown, label: string) =>
  check(actual === expected, label, `nhận ${JSON.stringify(actual)}, chờ ${JSON.stringify(expected)}`)

console.log('\n══ normalizeVocabWord ══')
eq(normalizeVocabWord('  Allocate.'), 'Allocate', 'bỏ khoảng trắng + dấu chấm cuối')
eq(normalizeVocabWord('“budget”'), 'budget', 'bỏ nháy cong bao ngoài')
eq(normalizeVocabWord('"(revenue),"'), 'revenue', 'bỏ nháy + ngoặc + phẩy lồng nhau')
eq(normalizeVocabWord('take   into\naccount'), 'take into account', 'gộp khoảng trắng/xuống dòng')
eq(normalizeVocabWord("company's"), "company's", 'giữ nháy ở giữa từ')
eq(normalizeVocabWord('well-known'), 'well-known', 'giữ gạch nối ở giữa')
eq(normalizeVocabWord('.,;!?'), '', 'chuỗi chỉ dấu câu → rỗng')
eq(normalizeVocabWord('café'), 'café', 'chuẩn hoá NFC')
check(!isValidVocabWord(''), 'từ rỗng không hợp lệ')
check(isValidVocabWord('x'.repeat(60)), '60 ký tự hợp lệ')
check(!isValidVocabWord('x'.repeat(61)), '61 ký tự KHÔNG hợp lệ')
eq(charLength('😀'.repeat(60)), 60, 'đếm theo code point như char_length (emoji = 1)')

console.log('\n══ normalizeDeckName ══')
eq(normalizeDeckName('  Văn   phòng  '), 'Văn phòng', 'gộp + trim khoảng trắng tên bộ')
eq(normalizeDeckName('Part 7.'), 'Part 7.', 'tên bộ giữ dấu câu')
check(isValidDeckName('x'.repeat(40)), 'tên bộ 40 ký tự hợp lệ')
check(!isValidDeckName('x'.repeat(41)), 'tên bộ 41 ký tự KHÔNG hợp lệ')
check(!isValidDeckName(normalizeDeckName('   ')), 'tên bộ chỉ khoảng trắng KHÔNG hợp lệ')

console.log('\n══ meaning / contextSentence ══')
eq(normalizeMeaning('   '), null, "meaning '' → null")
eq(normalizeMeaning(' phân bổ \n'), 'phân bổ', 'meaning trim')
eq(normalizeContextSentence('  The   budget\nwas  cut. '), 'The budget was cut.', 'context gộp khoảng trắng')
eq(normalizeContextSentence(''), null, "context '' → null")
check(isValidMeaning(null) && isValidContext(null), 'null luôn hợp lệ')
check(isValidContext('x'.repeat(300)) && !isValidContext('x'.repeat(301)), 'context trần 300')
check(isValidMeaning('x'.repeat(300)) && !isValidMeaning('x'.repeat(301)), 'meaning trần 300')

console.log('\n══ capturableWord ══')
eq(capturableWord(' allocated, '), 'allocated', 'chuẩn hoá từ bôi đen (bỏ khoảng trắng + phẩy)')
eq(capturableWord('take into account'), 'take into account', 'cụm 3 từ hợp lệ')
eq(capturableWord('one two three four'), 'one two three four', '4 từ hợp lệ')
eq(capturableWord('one two three four five'), null, '5 từ → null')
eq(capturableWord('x'.repeat(61)), null, '61 ký tự → null')
eq(capturableWord(' .,; '), null, 'chỉ dấu câu/khoảng trắng → null')

console.log('\n══ sentenceAround ══')
const at = (full: string, word: string, from = 0) => {
  const s = full.indexOf(word, from)
  return sentenceAround(full, s, s + word.length)
}
const P = 'Thank you for calling. The budget was allocated last week! Please hold.'
eq(at(P, 'allocated'), 'The budget was allocated last week!', 'lấy đúng câu giữa đoạn')
eq(at(P, 'Thank'), 'Thank you for calling.', 'câu đầu đoạn')
eq(at(P, 'hold'), 'Please hold.', 'câu cuối đoạn')
eq(at('M: Hi there.\nW: Is the  report   ready?', 'report'), 'W: Is the report ready?', 'gộp khoảng trắng trong câu')
eq(at('Dear Ms. Lee\nThe invoice is attached.', 'Lee'), 'Dear Ms. Lee', 'xuống dòng (dòng email/lượt lời) là ranh giới câu')
eq(at('Hello. Mr. Kim will call at 3 p.m. on Friday. Bye.', 'Kim'), 'Mr. Kim will call at 3 p.m. on Friday.', '"Mr." trước tên riêng KHÔNG cắt câu')
eq(at('No punctuation at all here', 'punctuation'), 'No punctuation at all here', 'không dấu câu → cả khối')
{
  const intl = Intl as unknown as { Segmenter?: unknown }
  const saved = intl.Segmenter
  intl.Segmenter = undefined
  eq(at(P, 'allocated'), 'The budget was allocated last week!', 'không có Intl.Segmenter → regex vẫn ra đúng câu')
  eq(at('Hello. Mr. Kim called.', 'Kim'), 'Mr. Kim called.', 'regex: "Mr." không cắt câu')
  intl.Segmenter = saved
}
const longText = `${'alpha '.repeat(60)}target ${'omega '.repeat(60)}end.`
const cut = at(longText, 'target')
check([...cut].length <= 300, 'câu > 300 ký tự bị cắt còn ≤ 300', String([...cut].length))
check(cut.includes('target'), 'cửa sổ cắt vẫn chứa từ', cut.slice(0, 40))
check(cut.startsWith('…') && cut.endsWith('…'), 'cắt hai đầu có dấu …', cut.slice(0, 10))
check(cut.split(' ').every((w) => /^…?(alpha|omega|target)…?$/.test(w)), 'không cắt giữa từ')
const tailCut = at(`${'word '.repeat(80)}final.`, 'final')
check([...tailCut].length <= 300 && tailCut.endsWith('final.') && tailCut.startsWith('…'), 'từ ở cuối câu dài → cửa sổ cuối', tailCut.slice(-20))

console.log('\n══ highlightWord ══')
const parts = highlightWord('Budget cuts hit the budget hard.', 'budget')
eq(parts.filter((p) => p.match).length, 2, 'tô MỌI lần xuất hiện, không phân biệt hoa thường')
eq(parts.map((p) => p.text).join(''), 'Budget cuts hit the budget hard.', 'ghép lại đúng câu gốc')
eq(parts[0].text, 'Budget', 'giữ nguyên hoa thường của câu')
eq(highlightWord('a.b and axb', 'a.b').filter((p) => p.match).length, 1, 'ký tự regex trong từ được escape')
eq(highlightWord('Nothing here', 'absent').length, 1, 'không khớp → 1 đoạn thường')
eq(highlightWord('The party had art on display.', 'art').filter((p) => p.match).map((p) => p.text).join('|'), 'art', 'chỉ tô nguyên từ: "art" không sáng trong "party"')
eq(highlightWord('The allocation was final.', 'allocat').filter((p) => p.match).length, 1, 'thẻ lưu nửa từ → vẫn tô theo chuỗi con')
eq(highlightWord('Some text', '  ').length, 1, 'từ rỗng → 1 đoạn thường')

console.log('\n══ formatReviewInterval ══')
for (const [seconds, label] of [
  [60, '1 phút'],
  [330, '6 phút'],
  [600, '10 phút'],
  [3570, '1 giờ'],
  [3 * 3600, '3 giờ'],
  [86_400, '1 ngày'],
  [8 * 86_400, '8 ngày'],
  [60 * 86_400, '2 tháng'],
  [45 * 86_400, '1,5 tháng'],
  [365 * 86_400, '1 năm'],
  [548 * 86_400, '1,5 năm'],
  [0, '1 phút'],
] as const) {
  eq(formatReviewInterval(seconds), label, `${seconds}s → "${label}"`)
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('chuẩn hoá sổ từ đúng'))
