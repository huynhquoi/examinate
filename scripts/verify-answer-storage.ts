/**
 * Test `answer-storage.ts` — merge localStorage ↔ server, và các đường degrade.
 *
 * Hàm thuần nên test được bằng Node dù nó sống trong `src/`.
 *
 * Vì sao đáng test: quy tắc merge quyết định bài làm của học sinh sống hay chết
 * khi F5. Sai chiều ưu tiên thì server ghi đè bản mới hơn và mất tối đa 2 phút bài
 * làm — âm thầm, không lỗi, không ai biết cho tới lúc xem điểm.
 *
 * Chạy: npm run verify:answer-storage
 */
import {
  answerStorageKey,
  answersEqual,
  clearStoredAnswers,
  mergeAnswers,
  readStoredAnswers,
  sanitizeAnswerMap,
  writeStoredAnswers,
  type AnswerMap,
  type AnswerStore,
} from '../src/features/exam/answer-storage.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const ATTEMPT = '00000000-0000-4000-8000-000000000041'
/** question_id phải là UUID — sanitize loại khoá không đúng dạng. */
const Q = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`

/** Store giả trong RAM. */
function fakeStore(initial: Record<string, string> = {}): AnswerStore & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v
    },
    removeItem: (k) => {
      delete data[k]
    },
  }
}

/** Store ném lỗi — chế độ riêng tư của Safari, hoặc quota đầy. */
const brokenStore: AnswerStore = {
  getItem: () => {
    throw new Error('SecurityError: localStorage bị chặn')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
  removeItem: () => {
    throw new Error('SecurityError')
  },
}

// ── merge: LOCAL THẮNG ──────────────────────────────────────────────────────
console.log('\n══ merge localStorage ↔ server ══')
{
  const local: AnswerMap = { [Q(1)]: 'A' }
  const server: AnswerMap = { [Q(1)]: 'B', [Q(2)]: 'C' }
  const m = mergeAnswers(local, server)
  want(m[Q(1)] === 'A', 'local thắng khi cả hai có cùng câu', m[Q(1)])
  // Đối chứng: không phải "local thắng" nghĩa là "bỏ hết server".
  want(m[Q(2)] === 'C', 'câu chỉ có ở server VẪN được giữ', m[Q(2)])
  want(Object.keys(m).length === 2, 'đủ 2 câu', String(Object.keys(m).length))
}
{
  // Mở trên máy khác: local rỗng → hoàn toàn dùng server.
  const m = mergeAnswers({}, { [Q(1)]: 'D' })
  want(m[Q(1)] === 'D', 'local rỗng → dùng server (mở máy khác)', m[Q(1)])
}
{
  // Đối chứng ngược: server rỗng thì local phải còn nguyên.
  const m = mergeAnswers({ [Q(1)]: 'A' }, {})
  want(m[Q(1)] === 'A', 'server rỗng → giữ local', m[Q(1)])
}

// ── sanitize: localStorage là vùng người dùng sửa được ──────────────────────
console.log('\n══ sanitize dữ liệu rác ══')
{
  const dirty = {
    [Q(1)]: 'A', // hợp lệ — ĐỐI CHỨNG, phải sống sót
    [Q(2)]: 'Z', // option không tồn tại
    [Q(3)]: 5, // không phải string
    'not-a-uuid': 'B', // khoá không phải UUID
    __proto__: { polluted: true },
  }
  const clean = sanitizeAnswerMap(JSON.parse(JSON.stringify(dirty)))
  want(clean[Q(1)] === 'A', 'giữ đáp án hợp lệ (đối chứng)', clean[Q(1)])
  want(!(Q(2) in clean), 'loại option "Z"')
  want(!(Q(3) in clean), 'loại value không phải string')
  want(!('not-a-uuid' in clean), 'loại khoá không phải UUID')
  want(
    ({} as Record<string, unknown>).polluted === undefined,
    'không prototype pollution',
  )
}
{
  want(Object.keys(sanitizeAnswerMap(null)).length === 0, 'null → {}')
  want(Object.keys(sanitizeAnswerMap('chuỗi')).length === 0, 'string → {}')
  want(Object.keys(sanitizeAnswerMap([1, 2])).length === 0, 'array → {}')
}

// ── read/write vòng tròn ────────────────────────────────────────────────────
console.log('\n══ ghi rồi đọc lại ══')
{
  const store = fakeStore()
  const answers: AnswerMap = { [Q(1)]: 'A', [Q(2)]: 'B' }
  want(writeStoredAnswers(store, ATTEMPT, answers), 'ghi thành công')
  want(
    answerStorageKey(ATTEMPT) === `examinate:answers:${ATTEMPT}`,
    'key đúng dạng',
    answerStorageKey(ATTEMPT),
  )
  const back = readStoredAnswers(store, ATTEMPT)
  want(answersEqual(back, answers), 'đọc lại đúng bản đã ghi')
}
{
  // Attempt khác KHÔNG thấy bài của attempt này — key phải tách theo attemptId.
  const store = fakeStore()
  writeStoredAnswers(store, ATTEMPT, { [Q(1)]: 'A' })
  const other = readStoredAnswers(store, '00000000-0000-4000-8000-0000000000aa')
  want(Object.keys(other).length === 0, 'attempt khác không đọc được bài của nhau')
}
{
  const store = fakeStore()
  writeStoredAnswers(store, ATTEMPT, { [Q(1)]: 'A' })
  clearStoredAnswers(store, ATTEMPT)
  want(Object.keys(readStoredAnswers(store, ATTEMPT)).length === 0, 'clear xoá sạch')
}

// ── degrade: storage hỏng / JSON hỏng ───────────────────────────────────────
console.log('\n══ storage không dùng được ══')
{
  want(Object.keys(readStoredAnswers(brokenStore, ATTEMPT)).length === 0, 'đọc lỗi → {} không nổ')
  want(
    writeStoredAnswers(brokenStore, ATTEMPT, { [Q(1)]: 'A' }) === false,
    'ghi lỗi → trả false (caller phải cảnh báo học sinh)',
  )
  clearStoredAnswers(brokenStore, ATTEMPT) // không được ném
  want(true, 'clear lỗi không ném')
}
{
  // JSON hỏng: ghi dở vì quota đầy, hoặc bị sửa tay.
  const store = fakeStore({ [answerStorageKey(ATTEMPT)]: '{"abc": ' })
  want(Object.keys(readStoredAnswers(store, ATTEMPT)).length === 0, 'JSON hỏng → {} không nổ')
}

// ── answersEqual: chống bắn snapshot vô ích ─────────────────────────────────
console.log('\n══ answersEqual ══')
{
  want(answersEqual({ [Q(1)]: 'A' }, { [Q(1)]: 'A' }), 'hai map giống nhau → equal')
  want(!answersEqual({ [Q(1)]: 'A' }, { [Q(1)]: 'B' }), 'khác giá trị → not equal')
  want(!answersEqual({ [Q(1)]: 'A' }, {}), 'khác số lượng → not equal')
  want(!answersEqual({}, { [Q(1)]: 'A' }), 'khác số lượng (chiều ngược) → not equal')
  want(answersEqual({}, {}), 'hai map rỗng → equal (không bắn snapshot rỗng)')
  // Tham chiếu khác nhau nhưng nội dung giống → PHẢI equal, nếu không nhịp 120s
  // biến thành nhịp bắn liên tục.
  const a: AnswerMap = { [Q(1)]: 'A' }
  want(answersEqual(a, { ...a }), 'so nội dung, không so tham chiếu')
}

// ── TEST CHÍNH CÁI HARNESS ──────────────────────────────────────────────────
// Suite luôn-xanh còn tệ hơn không có suite. Xem `lib/verify-harness.ts`.
console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử answer-storage đúng'))
