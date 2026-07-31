/**
 * Test `report-stall` — bù giờ khi audio đứng vì mạng. CLAUDE.md §6.
 *
 * Ba thứ file này bảo vệ:
 *   1. Cap 180s cưỡng chế Ở SERVER — client gửi 9999 vẫn chỉ tới 180
 *   2. Bù giờ thật sự nới deadline Listening (không chỉ ghi một con số vào DB)
 *   3. Chỉ bù khi ĐANG nghe — báo cáo đến muộn không nới deadline section khác
 *
 * Vì sao cap phải ở server: học sinh sửa được số client gửi. Cap đủ cứu mạng chập
 * chờn thật, không đủ để tự ngắt mạng xin thêm giờ (NEVER #10 — không đuổi theo xa hơn).
 *
 * Chạy: npm run verify:report-stall
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt, buildExam, cleanupAttempt, cleanupExam, getTeacherId, postFunction,
} from './lib/exam-fixtures.ts'
import { addAudioPart, setAttemptTiming } from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const FN = `${env.apiUrl}/functions/v1/report-stall`
const report = (body: unknown) => postFunction(FN, body)

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[STALL-TEST] Đề có audio', 2)

/**
 * Độ dài băng — QUYẾT ĐỊNH phần Nghe dài bao nhiêu, không phải `duration_listening`.
 *
 * Phần Nghe hết khi băng hết (§6, `effectiveListeningSeconds`). Đặt tường minh ở đây
 * vì mọi kỳ vọng về `secondsRemaining` dưới đây suy ra từ nó — hardcode 2700 là phép
 * thử sai, và nó ĐÃ FAIL đúng vì lý do đó.
 */
const AUDIO_SECONDS = 600
await addAudioPart(admin, exam.examId, 1, AUDIO_SECONDS)

const readCredit = async (attemptId: string) => {
  const { data } = await admin.from('exam_attempts')
    .select('stall_credit_seconds').eq('id', attemptId).single()
  return data?.stall_credit_seconds as number | undefined
}

/** Attempt đang NGHE: listening đã bắt đầu, chưa sang Reading. */
async function listeningAttempt(startedSecondsAgo = 60) {
  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  await setAttemptTiming(admin, a.attemptId, {
    listeningStartedAt: new Date(Date.now() - startedSecondsAgo * 1000),
    readingStartedAt: null,
  })
  return a
}

// ── Đầu vào sai ─────────────────────────────────────────────────────────────
console.log('\n══ đầu vào sai ══')
{
  const r = await report({ token: crypto.randomUUID(), seconds: 10 })
  check(r.status === 403, 'token không tồn tại → 403', String(r.status))
}
{
  const a = await listeningAttempt()
  const r = await report({ token: a.token, seconds: 'nhiều' })
  check(r.status === 400, 'seconds không phải số → 400', String(r.status))
  check(await readCredit(a.attemptId) === 0, 'không cộng gì', String(await readCredit(a.attemptId)))
  await cleanupAttempt(admin, a)
}

// ── Bù giờ bình thường ──────────────────────────────────────────────────────
console.log('\n══ bù 30s ══')
{
  const a = await listeningAttempt()
  const r = await report({ token: a.token, seconds: 30 })

  check(r.status === 200, 'HTTP 200', String(r.status))
  check(r.json?.stallCreditSeconds === 30, 'credit = 30', String(r.json?.stallCreditSeconds))
  check(await readCredit(a.attemptId) === 30, 'DB ghi 30', String(await readCredit(a.attemptId)))

  // Không chỉ ghi số — deadline phải LÙI RA THẬT, bằng không việc bù là vô nghĩa.
  //
  // Dung sai ±3s: `secondsRemaining` suy từ wall-clock server, nên thời gian dựng
  // fixture và bay request đều tính vào. So bằng `===` ở đây là phép thử phập phù —
  // nó đã FAIL vì lệch đúng 1 giây, không vì code sai.
  const noCredit = AUDIO_SECONDS - 60 // bắt đầu 60s trước, chưa bù
  const expected = noCredit + 30 // bù thêm 30s
  const actual = r.json?.secondsRemaining as number
  check(
    Math.abs(actual - expected) <= 3,
    `deadline lùi ra 30s (≈${expected}s, không phải ${noCredit}s)`,
    `${actual}`,
  )
  // ĐỐI CHỨNG: nếu bù KHÔNG có tác dụng thì con số phải quanh `noCredit`.
  check(actual > noCredit + 20, `ĐỐI CHỨNG: rõ ràng lớn hơn mốc không-bù (${noCredit})`, String(actual))
  check(typeof r.json?.listeningDeadline === 'string', 'trả deadline mới để client cập nhật ngay')

  // Cộng dồn nhiều lần — mạng chập chờn thì nó chập chờn liên tục.
  const r2 = await report({ token: a.token, seconds: 25 })
  check(r2.json?.stallCreditSeconds === 55, 'báo lần hai → cộng dồn thành 55', String(r2.json?.stallCreditSeconds))
  await cleanupAttempt(admin, a)
}

// ── CAP 180 ─────────────────────────────────────────────────────────────────
console.log('\n══ cap 180s ══')
{
  const a = await listeningAttempt()
  const r = await report({ token: a.token, seconds: 9999 })
  check(r.json?.stallCreditSeconds === 180, 'gửi 9999 → cap đúng 180', String(r.json?.stallCreditSeconds))
  check(await readCredit(a.attemptId) === 180, 'DB không vượt 180', String(await readCredit(a.attemptId)))

  // Báo thêm khi đã đầy → vẫn 180, không hơn.
  const r2 = await report({ token: a.token, seconds: 100 })
  check(r2.json?.stallCreditSeconds === 180, 'báo thêm khi đã cap → vẫn 180', String(r2.json?.stallCreditSeconds))
  await cleanupAttempt(admin, a)
}
{
  // Cộng dồn cũng phải cap, không chỉ một lần gửi lớn.
  const a = await listeningAttempt()
  for (let i = 0; i < 5; i++) await report({ token: a.token, seconds: 50 })
  check(await readCredit(a.attemptId) === 180, '5×50 = 250 → vẫn cap 180', String(await readCredit(a.attemptId)))
  await cleanupAttempt(admin, a)
}
{
  const a = await listeningAttempt()
  const r = await report({ token: a.token, seconds: -500 })
  check(r.status === 200, 'số âm không làm lỗi', String(r.status))
  check(await readCredit(a.attemptId) === 0, 'số âm → kẹp về 0, không tự siết deadline', String(await readCredit(a.attemptId)))
  await cleanupAttempt(admin, a)
}

// ── Chỉ bù khi ĐANG nghe ────────────────────────────────────────────────────
console.log('\n══ báo cáo đến muộn ══')
{
  // Đã sang Reading: audio không còn chạy, stall không còn nghĩa.
  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  const r = await report({ token: a.token, seconds: 60 })
  check(r.status === 200, 'không phải lỗi — client có thể bắn nốt lúc chuyển section', String(r.status))
  check(r.json?.ignored === true, 'bị BỎ QUA', String(r.json?.ignored))
  check(await readCredit(a.attemptId) === 0, 'KHÔNG nới deadline Reading', String(await readCredit(a.attemptId)))
  await cleanupAttempt(admin, a)
}

// ── Quyền ───────────────────────────────────────────────────────────────────
console.log('\n══ quyền EXECUTE add_stall_credit ══')
{
  const anon = createClient(env.apiUrl, env.publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const a = await listeningAttempt()
  const { error } = await anon.rpc('add_stall_credit', { p_attempt_id: a.attemptId, p_seconds: 180 })
  check(error?.code === '42501', 'anon KHÔNG gọi trực tiếp được (bypass cap)', error?.code ?? 'GỌI ĐƯỢC!')
  check(await readCredit(a.attemptId) === 0, 'ĐỐI CHỨNG: credit không đổi', String(await readCredit(a.attemptId)))
  await cleanupAttempt(admin, a)
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupExam(admin, exam.examId)
process.exit(h.summary('report-stall đúng'))
