/**
 * Test lối tắt dev `dev-skip-listening`.
 *
 * Đây là đường NGUY HIỂM NHẤT trong dự án: nó viết vào mốc thời gian mà việc chấm
 * điểm dựa vào (NEVER #3, #4). Nên phép thử ở đây nặng về CHỐT, không về tiện dụng.
 *
 * Sáu thứ file này bảo vệ:
 *   1. Lớp chốt CỨNG: `isLocalInstance` từ chối mọi URL hosted
 *   2. Source thật sự CÓ cả hai lớp (URL + secret) — không chỉ có comment nói vậy
 *   3. Bỏ qua xong thì sang phần ĐỌC với ĐỦ 75 phút, KHÔNG nhảy vào `time_up`
 *   4. Chưa bấm "Bắt đầu" → từ chối (409), không dời mốc chưa tồn tại
 *   5. Bài đã nộp → từ chối (409)
 *   6. Token rác → 400, và KHÔNG đụng attempt nào
 *
 * Chạy: npm run verify:dev-skip-listening
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import {
  buildAttempt,
  buildExam,
  cleanupAttempt,
  cleanupExam,
  getTeacherId,
  postFunction,
} from './lib/exam-fixtures.ts'
import { addAudioPart } from './lib/grading-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { computeSkipTargetOffset } from '../supabase/functions/dev-skip-listening/compute-skip-target.ts'
import { isLocalInstance } from '../supabase/functions/dev-skip-listening/is-local-instance.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const SKIP = `${env.apiUrl}/functions/v1/dev-skip-listening`
const START = `${env.apiUrl}/functions/v1/start-attempt`

const h = makeHarness()
const check = h.want

// ── 1. Lớp chốt cứng: URL ────────────────────────────────────────────────────
console.log('\n══ chốt theo URL (lớp không cấu hình sai được) ══')
{
  for (const url of [
    'https://qufximgmstophbdysilg.supabase.co',
    'https://abc.supabase.co',
    'https://example.com',
    '',
  ]) {
    check(!isLocalInstance(url), `TỪ CHỐI "${url || '(rỗng)'}"`)
  }
  // ĐỐI CHỨNG: local thì phải nhận, bằng không phép thử trên xanh vì hàm luôn false.
  for (const url of ['http://kong:8000', 'http://127.0.0.1:55321', 'http://localhost:55321']) {
    check(isLocalInstance(url), `ĐỐI CHỨNG: NHẬN "${url}"`)
  }
}

// ── 2. Source có thật cả hai lớp ─────────────────────────────────────────────
console.log('\n══ hai lớp có trong source ══')
{
  // Bỏ comment trước khi grep — comment giải thích lớp chốt sẽ khớp và làm PASS oan
  // (bẫy đã gặp ở guard đọc source của `sync-answers`).
  const src = readFileSync('supabase/functions/dev-skip-listening/index.ts', 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
  check(src.includes('isLocalInstance(supabaseUrl)'), 'CÓ kiểm URL local trong thân function')
  check(src.includes("Deno.env.get('DEV_SHORTCUTS') !== 'true'"), 'CÓ kiểm secret DEV_SHORTCUTS')
  check(
    src.indexOf('isLocalInstance(supabaseUrl)') < src.indexOf('req.json()'),
    'kiểm URL đứng TRƯỚC khi đọc body (không xử lý gì trước khi chốt)',
  )
}

// ── Phép tính offset đích — hàm thuần, kiểm cả biên ─────────────────────────
console.log('\n══ tính offset đích ══')
{
  const seg = (id: string, order: number, dur: number) => ({
    groupId: id,
    part: 1,
    orderIndex: order,
    path: '',
    durationSeconds: dur,
  })
  // Ba đoạn: 10s, 20s, 30s → biên ở 10 và 30, hết ở 60.
  const segments = [seg('a', 0, 10), seg('b', 1, 20), seg('c', 2, 30)]
  const at = (offset: number) =>
    computeSkipTargetOffset('segment', { segments, offsetSeconds: offset, listeningSeconds: 60 })

  check(at(0) === 11, 'giữa đoạn 1 (offset 0) → 11 = đầu đoạn 2 + 1', String(at(0)))
  check(at(5) === 11, 'giữa đoạn 1 (offset 5) → vẫn 11', String(at(5)))
  check(at(9) === 11, 'sát cuối đoạn 1 (offset 9) → 11', String(at(9)))
  check(at(10) === 31, 'đầu đoạn 2 (offset 10) → 31 = đầu đoạn 3 + 1', String(at(10)))
  check(at(30) === 61, 'đầu đoạn 3 → 61 = hết audio + 1', String(at(30)))
  check(at(60) === null, 'đã qua hết audio → null, không còn gì bỏ qua', String(at(60)))

  // ĐỐI CHỨNG: mỗi lần bỏ qua nhảy ĐÚNG MỘT đoạn, không phải hai.
  check(
    at(0) !== 31,
    'ĐỐI CHỨNG: từ đoạn 1 KHÔNG nhảy thẳng sang đoạn 3',
    `${at(0)} (đoạn 3 bắt đầu ở 30)`,
  )
  // Thứ tự phát do `inPlayOrder` quyết, không phải thứ tự mảng.
  const shuffled = [seg('c', 2, 30), seg('a', 0, 10), seg('b', 1, 20)]
  check(
    computeSkipTargetOffset('segment', { segments: shuffled, offsetSeconds: 0, listeningSeconds: 60 }) === 11,
    'sắp lại theo (part, order) trước khi tính — mảng vào lộn thứ tự vẫn đúng',
  )

  check(
    computeSkipTargetOffset('all', { segments, offsetSeconds: 5, listeningSeconds: 60 }) === 62,
    "mode 'all' → vượt trần 2 giây",
  )
}

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[DEVSKIP-TEST] Đề có audio', 5)
await addAudioPart(admin, exam.examId, 1)

try {
  // ── 4. Chưa bấm Bắt đầu ────────────────────────────────────────────────────
  console.log('\n══ chưa bấm Bắt đầu ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    await admin
      .from('exam_attempts')
      .update({ listening_started_at: null, reading_started_at: null, status: 'pending' })
      .eq('id', a.attemptId)

    const r = await postFunction(SKIP, { token: a.token })
    check(r.status === 409, 'từ chối → 409', String(r.status))
    check(
      String(r.json?.message ?? '').includes('Bắt đầu'),
      'nói rõ phải bấm Bắt đầu trước',
      String(r.json?.message ?? '').slice(0, 50),
    )
    const { data } = await admin
      .from('exam_attempts')
      .select('listening_started_at')
      .eq('id', a.attemptId)
      .single()
    check(data?.listening_started_at === null, 'và KHÔNG dời mốc nào', String(data?.listening_started_at))
    await cleanupAttempt(admin, a)
  }

  // ── 3. Bỏ qua rồi sang phần Đọc với ĐỦ giờ ────────────────────────────────
  console.log('\n══ bỏ qua rồi sang phần Đọc ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    /**
     * `buildAttempt` dựng attempt ĐÃ Ở PHẦN ĐỌC (`reading_started_at` sẵn) — nó sinh ra
     * cho các test phần Đọc. Không xoá mốc đó thì lệnh bỏ qua trả "đã ở phần Đọc" và
     * bốn phép thử dưới nhận `undefined`. Đặt lại đúng trạng thái "vừa bấm Bắt đầu".
     */
    await admin
      .from('exam_attempts')
      .update({
        listening_started_at: new Date().toISOString(),
        reading_started_at: null,
        status: 'in_progress',
      })
      .eq('id', a.attemptId)

    const before = await postFunction(START, { token: a.token })
    check(before.json?.phase === 'listening', 'ĐỐI CHỨNG: trước khi bỏ qua đang ở Listening',
      String(before.json?.phase))

    const r = await postFunction(SKIP, { token: a.token })
    check(r.status === 200, 'bỏ qua → 200', String(r.status))
    check((r.json?.skippedSeconds as number) > 0, 'báo số giây đã bỏ qua',
      String(r.json?.skippedSeconds))

    const after = await postFunction(START, { token: a.token })
    check(after.json?.phase === 'reading', 'GIỜ ở phần Đọc', String(after.json?.phase))

    /**
     * Phép thử QUAN TRỌNG NHẤT của file này.
     *
     * Dời mốc quá xa thì `attempt-state` đóng dấu `reading_started_at` bằng hạn Nghe —
     * một mốc ở quá khứ — nên phần Đọc HẾT GIỜ luôn và học sinh nhảy vào `time_up`.
     * Lối tắt mà đưa người test vào `time_up` thì trông y như một bug thật.
     */
    const remaining = (after.json?.timing as { secondsRemaining?: number } | undefined)
      ?.secondsRemaining
    check(
      remaining !== undefined && remaining > 4400,
      'và còn GẦN ĐỦ 75 phút — KHÔNG nhảy vào time_up',
      `còn ${remaining}s`,
    )
    check(after.json?.phase !== 'time_up', 'ĐỐI CHỨNG: phase KHÔNG phải time_up', String(after.json?.phase))

    // Gọi lại lần hai: đã ở phần Đọc → trả ok kèm ghi chú, không dời thêm.
    const again = await postFunction(SKIP, { token: a.token })
    check(again.status === 200, 'gọi lại → 200 (không hỏng gì)', String(again.status))
    check(
      String(again.json?.note ?? '').includes('Đã ở phần Đọc'),
      'và nói rõ không cần bỏ qua nữa',
      String(again.json?.note ?? ''),
    )
    await cleanupAttempt(admin, a)
  }

  // ── Bỏ qua TỪNG ĐOẠN qua đường dây thật ───────────────────────────────────
  console.log('\n══ bỏ qua từng đoạn ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    await admin
      .from('exam_attempts')
      .update({
        listening_started_at: new Date().toISOString(),
        reading_started_at: null,
        status: 'in_progress',
      })
      .eq('id', a.attemptId)

    // Fixture có MỘT đoạn 600s (addAudioPart) → bỏ qua một đoạn là hết audio.
    const r = await postFunction(SKIP, { token: a.token, mode: 'segment' })
    check(r.status === 200, 'bỏ qua đoạn → 200', String(r.status))
    check(r.json?.mode === 'segment', 'server hiểu đúng mode', String(r.json?.mode))
    check(
      (r.json?.offsetAfter as number) > (r.json?.offsetBefore as number),
      'offset TIẾN LÊN',
      `${r.json?.offsetBefore} → ${r.json?.offsetAfter}`,
    )
    check(
      (r.json?.skippedSeconds as number) <= 601,
      'chỉ bỏ qua PHẦN CÒN LẠI của đoạn, không nhiều hơn',
      `${r.json?.skippedSeconds}s cho đoạn 600s`,
    )

    // Gọi lại: đã qua hết audio (chỉ có 1 đoạn) → nói rõ không còn gì.
    const again = await postFunction(SKIP, { token: a.token, mode: 'segment' })
    check(
      String(again.json?.note ?? '').includes('không còn đoạn nào'),
      'gọi lại khi đã hết audio → nói rõ, không dời bừa',
      String(again.json?.note ?? again.json?.mode ?? ''),
    )
    await cleanupAttempt(admin, a)
  }

  // ── 5 + 6. Bài đã nộp, và token rác ───────────────────────────────────────
  console.log('\n══ đã nộp / token rác ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    await admin
      .from('exam_attempts')
      .update({ status: 'submitted', submitted_at: new Date().toISOString() })
      .eq('id', a.attemptId)
    const r = await postFunction(SKIP, { token: a.token })
    check(r.status === 409, 'bài đã nộp → 409', String(r.status))
    await cleanupAttempt(admin, a)

    const junk = await postFunction(SKIP, { token: 'khong-phai-uuid' })
    check(junk.status === 400, 'token rác → 400', String(junk.status))
    const missing = await postFunction(SKIP, { token: crypto.randomUUID() })
    check(missing.status === 404, 'token không tồn tại → 404', String(missing.status))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('lối tắt dev bỏ qua phần Nghe đúng'))
