/**
 * Test `sync-answers` — ĐƯỜNG GHI CHÍNH.
 *
 * Ba thứ file này tồn tại để bảo vệ:
 *   1. IDEMPOTENT — gửi cùng batch 2 lần, DB không đổi ở lần 2
 *   2. NEVER #4 — `answered_at` client khai bị BỎ QUA, server tự đóng dấu
 *   3. Response không phản chiếu mảnh đề nào
 *
 * Phần luật hợp lệ + vòng đời (câu của đề khác, option rác, quá deadline, đã nộp,
 * hợp đồng beacon) nằm ở `verify-sync-answers-guards.ts`.
 *
 * Chạy: npm run verify:sync-answers
 */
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
const rows = () => readAnswerRows(admin, a.attemptId)

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[SYNC-TEST] Đề chính')
const a = await buildAttempt(admin, teacherId, exam.examId)

const Q101 = exam.byNo.get(101)!
const Q102 = exam.byNo.get(102)!

// ── token sai ───────────────────────────────────────────────────────────────
console.log('\n══ token không dùng được ══')
{
  const r = await post({ token: crypto.randomUUID(), answers: {} })
  check(r.status === 403, 'token không tồn tại → 403', String(r.status))
}
{
  const r = await post({ token: 'không-phải-uuid', answers: {} })
  check(r.status === 403, 'token không phải UUID → 403', String(r.status))
}
{
  const r = await post({ token: a.token, answers: 'chuỗi' })
  check(r.status === 400, 'answers không phải object → 400', String(r.status))
}
{
  // ĐỐI CHỨNG: guard không được chặn oan đường đi hợp lệ.
  const r = await post({ token: a.token, answers: {} })
  check(r.status === 200, 'ĐỐI CHỨNG: token hợp lệ + answers rỗng → 200', String(r.status))
}

// ── ghi lần đầu ─────────────────────────────────────────────────────────────
console.log('\n══ ghi snapshot đầu tiên ══')
{
  const r = await post({ token: a.token, answers: { [Q101]: 'B', [Q102]: 'C' } })
  check(r.status === 200, 'HTTP 200', String(r.status))
  check(r.json?.syncedCount === 2, 'syncedCount = 2', String(r.json?.syncedCount))

  const got = await rows()
  check(got.length === 2, 'DB có 2 dòng', String(got.length))
  check(
    got.find((x) => x.question_id === Q101)?.selected === 'B',
    'câu 101 lưu đúng "B"',
    got.find((x) => x.question_id === Q101)?.selected,
  )
  // `got.length > 0 &&` KHÔNG phải phòng thủ thừa: `.every()` trên mảng RỖNG trả
  // `true`, nên hai phép thử dưới đây từng PASS trong lần chạy mà function trả 404
  // và DB không có dòng nào. Đó đúng là loại "suite luôn-xanh" mà HANDOFF §6 cảnh báo.
  check(
    got.length > 0 && got.every((x) => x.server_synced_at !== null),
    'server_synced_at được đóng dấu',
    `${got.length} dòng`,
  )
  check(
    got.length > 0 && got.every((x) => x.is_correct === null),
    'is_correct để NULL — sync KHÔNG chấm điểm (phase 06 mới ghi)',
    `${got.length} dòng`,
  )
}

// ── IDEMPOTENT ──────────────────────────────────────────────────────────────
console.log('\n══ idempotent: gửi lại cùng batch ══')
{
  const before = await rows()
  const beforeStamp = before.find((x) => x.question_id === Q101)?.server_synced_at

  const r = await post({ token: a.token, answers: { [Q101]: 'B', [Q102]: 'C' } })
  check(r.status === 200, 'lần 2 vẫn 200', String(r.status))

  const after = await rows()
  check(after.length === 2, 'KHÔNG sinh dòng trùng (vẫn 2 dòng)', String(after.length))
  check(
    after.find((x) => x.question_id === Q101)?.selected === 'B',
    'giá trị không đổi',
    after.find((x) => x.question_id === Q101)?.selected,
  )
  // `server_synced_at` được làm mới mỗi lần sync — đó là CHỦ ĐÍCH, không phải lỗi
  // idempotency: mốc đó trả lời "server thấy đáp án này lúc nào", và phase 06 cần
  // mốc mới nhất để clamp. Nội dung bài làm mới là thứ phải bất biến.
  const afterStamp = after.find((x) => x.question_id === Q101)?.server_synced_at
  check(
    typeof afterStamp === 'string' && typeof beforeStamp === 'string',
    'server_synced_at vẫn có giá trị sau lần 2',
    `${beforeStamp} → ${afterStamp}`,
  )
}

// ── đổi đáp án ──────────────────────────────────────────────────────────────
console.log('\n══ đổi ý: snapshot mới ghi đè ══')
{
  await post({ token: a.token, answers: { [Q101]: 'A', [Q102]: 'C' } })
  const got = await rows()
  check(
    got.find((x) => x.question_id === Q101)?.selected === 'A',
    'câu 101 đổi B → A',
    got.find((x) => x.question_id === Q101)?.selected,
  )
  check(got.length === 2, 'vẫn 2 dòng', String(got.length))
}

// ── NEVER #4: answered_at client khai bị BỎ QUA ─────────────────────────────
console.log('\n══ NEVER #4: answered_at do client khai ══')
{
  const FAKE = new Date(Date.now() - 3600_000).toISOString() // lùi 1 tiếng
  const sentAt = Date.now()
  const r = await post({
    token: a.token,
    // Gửi cả hai kiểu: field ngang cấp, và nhồi vào giá trị.
    answers: { [Q101]: 'A', [Q102]: 'C' },
    answered_at: FAKE,
    answers_meta: { [Q101]: { answered_at: FAKE } },
  })
  check(r.status === 200, 'vẫn nhận request (không nổ vì field lạ)', String(r.status))

  const row = (await rows()).find((x) => x.question_id === Q101)
  check(row?.answered_at === null, 'answered_at trong DB = NULL', String(row?.answered_at))

  const stamp = new Date(row!.server_synced_at as string).getTime()
  check(
    Math.abs(stamp - sentAt) < 30_000,
    'server_synced_at = giờ SERVER (không phải giá trị giả lùi 1 tiếng)',
    `lệch ${Math.round((stamp - sentAt) / 1000)}s`,
  )
  check(
    stamp - new Date(FAKE).getTime() > 3000_000,
    'ĐỐI CHỨNG: cách xa mốc giả đúng ~1 tiếng',
  )
}

// ── không phản chiếu dữ liệu đề ─────────────────────────────────────────────
console.log('\n══ response không chứa mảnh đề ══')
{
  const r = await post({ token: a.token, answers: { [Q101]: 'B' } })
  for (const key of ['correct_answer', 'explanation', 'transcript', 'question_text', 'option_a']) {
    check(!r.text.includes(key), `KHÔNG có "${key}" trong response`)
  }
  // ĐỐI CHỨNG: payload không rỗng — nếu rỗng thì mọi phép grep trên cũng "đạt".
  check(r.text.includes('syncedCount'), 'ĐỐI CHỨNG: response không rỗng', r.text)
}

// ── snapshot quá lớn ────────────────────────────────────────────────────────
console.log('\n══ chặn snapshot rác ══')
{
  const huge: Record<string, string> = {}
  for (let i = 0; i < 501; i++) huge[crypto.randomUUID()] = 'A'
  const r = await post({ token: a.token, answers: huge })
  check(r.status === 400, '>500 câu → 400, không bắt server đọc rác', String(r.status))
}

// ── TEST CHÍNH CÁI HARNESS ──────────────────────────────────────────────────
console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupAttempt(admin, a)
await cleanupExam(admin, exam.examId)

process.exit(h.summary('sync-answers: đường ghi chính đúng'))
