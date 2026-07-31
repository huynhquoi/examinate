/**
 * Test `sync-answers` — LUẬT HỢP LỆ, VÒNG ĐỜI, HỢP ĐỒNG VỚI CLIENT.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Không nhận câu của đề khác — FK chỉ kiểm "tồn tại", không kiểm "thuộc đề này"
 *   2. CLAMP KHÔNG REJECT — quá deadline vẫn nhận, phase 06 mới loại khi chấm
 *   3. Đã nộp thì KHÔNG ghi đè, và client PHẢI hiểu được tín hiệu đó
 *   4. Beacon (`beforeunload`) gửi được — cả phía server lẫn phía client
 *
 * Đường ghi chính (idempotent, NEVER #4) ở `verify-sync-answers.ts`.
 * Chạy: npm run verify:sync-answers-guards
 */
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt,
  buildExam,
  cleanupAttempt,
  cleanupExam,
  getTeacherId,
  postFunction,
  readAnswerRows,
} from './lib/exam-fixtures.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/sync-answers`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const post = (body: unknown, contentType?: string) => postFunction(FN, body, contentType)

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[SYNC-GUARDS] Đề chính')
const other = await buildExam(admin, teacherId, '[SYNC-GUARDS] Đề KHÁC')
const a = await buildAttempt(admin, teacherId, exam.examId)
const rows = () => readAnswerRows(admin, a.attemptId)

const Q101 = exam.byNo.get(101)!
const Q102 = exam.byNo.get(102)!
const Q7 = exam.byNo.get(7)!
/** Câu HỢP LỆ nhưng thuộc đề khác — FK cho qua, chỉ lọc theo exam_id mới bắt được. */
const FOREIGN = other.byNo.get(101)!

// Giá trị hợp lệ làm nền cho các phép thử "không ghi đè bằng rác".
await post({ token: a.token, answers: { [Q101]: 'A' } })

// ── câu của đề KHÁC ─────────────────────────────────────────────────────────
console.log('\n══ câu không thuộc đề này ══')
{
  const r = await post({ token: a.token, answers: { [Q101]: 'A', [FOREIGN]: 'D' } })
  check(r.status === 200, 'không reject cả batch vì một câu lạ', String(r.status))
  check(r.json?.syncedCount === 1, 'chỉ nhận 1 câu hợp lệ', String(r.json?.syncedCount))
  check(r.json?.rejectedCount === 1, 'đếm 1 câu bị loại', String(r.json?.rejectedCount))

  const got = await rows()
  check(!got.some((x) => x.question_id === FOREIGN), 'câu của đề khác KHÔNG vào DB')
  check(got.some((x) => x.question_id === Q101), 'ĐỐI CHỨNG: câu đúng đề VẪN vào DB')
}

// ── option không hợp lệ ─────────────────────────────────────────────────────
console.log('\n══ option rác ══')
{
  const r = await post({ token: a.token, answers: { [Q101]: 'Z', [Q102]: 'C' } })
  check(r.json?.syncedCount === 1, 'loại option "Z", giữ "C"', String(r.json?.syncedCount))
  const got = await rows()
  check(
    got.find((x) => x.question_id === Q101)?.selected === 'A',
    'câu 101 giữ giá trị hợp lệ CŨ, không bị "Z" ghi đè',
    got.find((x) => x.question_id === Q101)?.selected,
  )
}
{
  // Part 2 chỉ có A/B/C (§3). "D" ở đây là client bịa.
  const r = await post({ token: a.token, answers: { [Q7]: 'D' } })
  check(r.json?.syncedCount === 0, 'Part 2 + đáp án D → loại', String(r.json?.syncedCount))
  check(!(await rows()).some((x) => x.question_id === Q7), 'không ghi D cho câu Part 2')
}
{
  // ĐỐI CHỨNG: Part 2 vẫn nhận A/B/C bình thường.
  const r = await post({ token: a.token, answers: { [Q7]: 'C' } })
  check(r.json?.syncedCount === 1, 'ĐỐI CHỨNG: Part 2 + đáp án C → nhận', String(r.json?.syncedCount))
  const got = await rows()
  check(
    got.find((x) => x.question_id === Q7)?.selected === 'C',
    'câu Part 2 lưu "C"',
    got.find((x) => x.question_id === Q7)?.selected,
  )
}

// ── beacon: server nhận text/plain ──────────────────────────────────────────
console.log('\n══ sendBeacon: Content-Type text/plain ══')
{
  // `navigator.sendBeacon` không đặt được header. Nếu function đòi
  // `application/json` thì đúng cái trigger cứu bài lúc đóng tab sẽ im lặng chết.
  const r = await post({ token: a.token, answers: { [Q101]: 'B' } }, 'text/plain')
  check(r.status === 200, 'text/plain vẫn nhận', String(r.status))
  check(r.json?.syncedCount === 1, 'ghi được qua đường beacon', String(r.json?.syncedCount))
}
console.log('\n══ sendBeacon: hợp đồng phía client ══')
{
  /**
   * Bug đã sập một lần, và sập ÂM THẦM — lý do đầy đủ ở `exam-api.ts` →
   * `syncAnswersBeacon`, và ở HANDOFF §2.
   *
   * Điểm cốt lõi: phép thử phía server ở trên là ĐIỀU KIỆN CẦN, chưa phải điều kiện
   * đủ — nó VẪN XANH khi client mang bug này. Phải chốt cả phía client.
   *
   * Kiểm ở mức source vì `exam-api.ts` đọc `import.meta.env`, không import được từ Node.
   */
  const src = await readFile(new URL('../src/features/exam/exam-api.ts', import.meta.url), 'utf8')
  const beaconFn = src.slice(src.indexOf('export function syncAnswersBeacon'))
  check(beaconFn.length > 0, 'tìm được syncAnswersBeacon trong exam-api.ts (mốc grep còn đúng)')
  // Hằng số tách ra ngoài lời gọi `new Blob` sẽ làm regex này miss. Miss thì phép thử
  // dưới FAIL (vì `undefined`), không phải pass — fail-closed có chủ đích.
  const blobType = /new Blob\(\[[^\]]*\],\s*\{\s*type:\s*'([^']+)'/.exec(beaconFn)?.[1]
  const CORS_SAFELISTED = ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']
  check(
    blobType !== undefined && CORS_SAFELISTED.includes(blobType),
    'syncAnswersBeacon dùng Content-Type thuộc danh sách an toàn CORS',
    blobType ?? 'KHÔNG TÌM THẤY Blob type',
  )
  check(
    blobType !== 'application/json',
    'ĐỐI CHỨNG: KHÔNG phải application/json (type đó buộc preflight → beacon chết)',
  )
}

// ── CLAMP KHÔNG REJECT: quá deadline vẫn nhận ───────────────────────────────
console.log('\n══ quá deadline: VẪN NHẬN (clamp, không reject) ══')
{
  // Reading bắt đầu 5000s trước → quá deadline 4500s.
  const late = await buildAttempt(admin, teacherId, exam.examId, 5000)
  const r = await post({ token: late.token, answers: { [Q101]: 'B' } })
  check(r.status === 200, 'quá giờ → VẪN 200, không reject', String(r.status))
  check(r.json?.syncedCount === 1, 'vẫn ghi vào DB', String(r.json?.syncedCount))
  const got = await readAnswerRows(admin, late.attemptId)
  check(got.length === 1, 'dòng có mặt để phase 06 tự loại khi chấm', String(got.length))
  await cleanupAttempt(admin, late)
}

// ── đã nộp: KHÔNG ghi đè, và client phải HIỂU được ──────────────────────────
console.log('\n══ đã nộp: tab cũ không ghi đè được ══')
{
  const done = await buildAttempt(admin, teacherId, exam.examId)
  await post({ token: done.token, answers: { [Q101]: 'B' } })
  await admin
    .from('exam_attempts')
    .update({ status: 'submitted', submitted_at: new Date().toISOString() })
    .eq('id', done.attemptId)

  const r = await post({ token: done.token, answers: { [Q101]: 'A', [Q102]: 'D' } })
  check(r.status === 200, 'trả 200 (với client thì "đã nộp" là kết cục thành công)', String(r.status))
  check(r.json?.syncedCount === 0, 'syncedCount = 0', String(r.json?.syncedCount))

  // TÍN HIỆU CLIENT SỐNG NHỜ: server trả 200 rồi BỎ snapshot. Client chỉ nhìn
  // `res.ok` sẽ hiện "Đã lưu" — mất bài âm thầm kèm UI nói dối. `phase` là thứ duy
  // nhất phân biệt được. Xem `AttemptFinalizedError` trong `exam-api.ts`.
  check(r.json?.phase === 'submitted', 'response mang phase = "submitted"', String(r.json?.phase))

  const got = await readAnswerRows(admin, done.attemptId)
  check(got.length === 1, 'KHÔNG thêm dòng mới', String(got.length))
  check(got[0]?.selected === 'B', 'đáp án đã chốt KHÔNG bị ghi đè', got[0]?.selected)
  await cleanupAttempt(admin, done)
}
{
  // Phía client: `syncAnswers` PHẢI ném khi thấy `phase: 'submitted'`, và
  // `use-answer-sync` PHẢI không gọi `markSynced` ở nhánh lỗi.
  const api = await readFile(new URL('../src/features/exam/exam-api.ts', import.meta.url), 'utf8')
  check(
    /result\.phase === 'submitted'/.test(api) && /throw new AttemptFinalizedError/.test(api),
    'syncAnswers kiểm phase và ném AttemptFinalizedError',
  )
  const hook = await readFile(
    new URL('../src/features/exam/use-answer-sync.ts', import.meta.url),
    'utf8',
  )
  // Kiểm MỐC trước khi cắt (finding M13). Đổi tên `err` thành `error` làm `indexOf`
  // trả -1, `slice(-1, N)` ra chuỗi gần như rỗng, và phép thử "KHÔNG gọi markSynced"
  // pass vì chẳng có gì để đọc. Đối chứng ở dưới có bắt được, nhưng nó báo sai lý do —
  // người đọc log sẽ đi tìm bug trong `use-answer-sync.ts` chứ không nghĩ tới cái grep.
  const catchAt = /\}\s*catch\s*\(\s*\w+/.exec(hook)?.index ?? -1
  const finallyAt = hook.indexOf('} finally {')
  check(catchAt !== -1, 'tìm được khối catch trong use-answer-sync.ts (mốc grep còn đúng)')
  check(finallyAt > catchAt, 'tìm được khối finally sau catch', `catch @${catchAt}, finally @${finallyAt}`)
  const catchBlock = catchAt !== -1 && finallyAt > catchAt ? hook.slice(catchAt, finallyAt) : ''
  // Bỏ COMMENT trước khi grep: chính khối catch có comment "CỐ Ý KHÔNG gọi
  // markSynced", và grep trên text thô khớp vào đó rồi báo FAIL oan. Nhìn CODE.
  const code = catchBlock.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  check(
    !/markSynced\s*\(/.test(code),
    'nhánh lỗi KHÔNG gọi markSynced (không được hiện "Đã lưu" khi server đã bỏ)',
  )
  check(
    /AttemptFinalizedError/.test(code),
    'ĐỐI CHỨNG: nhánh lỗi có xử lý AttemptFinalizedError (grep chạy trên code, không phải comment)',
  )
}

// ── TEST CHÍNH CÁI HARNESS ──────────────────────────────────────────────────
console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupAttempt(admin, a)
await cleanupExam(admin, exam.examId)
await cleanupExam(admin, other.examId)

process.exit(h.summary('sync-answers: luật hợp lệ + vòng đời đúng'))
