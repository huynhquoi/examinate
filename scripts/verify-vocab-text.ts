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

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('chuẩn hoá sổ từ đúng'))
