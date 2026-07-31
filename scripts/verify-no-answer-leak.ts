/**
 * Kiểm `start-attempt` KHÔNG lộ đáp án. CLAUDE.md NEVER #1.
 *
 * Đây là phép thử quan trọng nhất của dự án: đây là cổng duy nhất đề đi ra client.
 *
 * ─── BẪY PHẢI TRÁNH ────────────────────────────────────────────────────────
 *
 * `grep correct_answer` trên một payload RỖNG cũng trả 0 — và trông y như đã an
 * toàn. Nên mọi phép thử "không có X" ở đây đều đi kèm một phép thử đối chứng
 * "có Y": nếu `option_d` đếm được > 0 thì payload thật sự chứa đề, và lúc đó
 * việc `correct_answer` = 0 mới có nghĩa.
 *
 * Kiểm cả KHOÁ (`"correct_answer"`) lẫn GIÁ TRỊ (nội dung explanation thật trong
 * fixture) — một cột đổi tên vẫn bị bắt qua giá trị.
 *
 * Chạy: npm run verify:no-answer-leak
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/start-attempt`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

/** Token cố định do supabase/seed.sql tạo. */
const SEED_TOKEN = '00000000-0000-4000-8000-0000000000ff'
const SEED_ATTEMPT = '00000000-0000-4000-8000-000000000041'
const SEED_EXAM = '00000000-0000-4000-8000-000000000021'

const h = makeHarness()
const check = h.want

/** Chỉ những field script này thật sự đọc — không cần mô tả cả payload. */
type FnResponse = {
  phase?: string
  message?: string
  questions?: unknown[]
  groups?: unknown[]
  audioSegments?: unknown[]
  timing?: {
    listeningDeadline: string | null
    secondsRemaining: number
  }
  score?: { total: number | null }
}

async function callFn(
  token: unknown,
): Promise<{ status: number; text: string; json: FnResponse | null }> {
  const res = await fetch(FN, {
    method: 'POST',
    headers: { apikey: env.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  const text = await res.text()
  let parsed: FnResponse | null = null
  try { parsed = JSON.parse(text) as FnResponse } catch { /* để null */ }
  return { status: res.status, text, json: parsed }
}

/** Đưa attempt về trạng thái pending sạch giữa các phép thử. */
async function resetAttempt(patch: Record<string, unknown> = {}) {
  await admin.from('exam_attempts').update({
    status: 'pending',
    listening_started_at: null,
    reading_started_at: null,
    submitted_at: null,
    stall_credit_seconds: 0,
    raw_listening: null, raw_reading: null,
    scaled_listening: null, scaled_reading: null, total_score: null,
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    ...patch,
  }).eq('id', SEED_ATTEMPT)
  await admin.from('exams').update({ is_published: true }).eq('id', SEED_EXAM)
}

// Lấy bí mật THẬT từ DB để tìm chính giá trị đó trong payload.
const { data: secretRow } = await admin
  .from('questions').select('correct_answer, explanation')
  .eq('exam_id', SEED_EXAM).eq('question_no', 101).single()
const secretExplanation = secretRow?.explanation ?? ''

// ════════════════════════════════════════════════════════════════════════════
console.log('\n══ token hợp lệ: payload PHẢI có đề, PHẢI KHÔNG có đáp án ══')
await resetAttempt()
{
  const { status, text, json } = await callFn(SEED_TOKEN)
  check(status === 200, 'HTTP 200', String(status))

  // Đối chứng: payload thật sự chứa đề. Không có bước này thì mọi "0 lần" bên
  // dưới đều vô nghĩa.
  const nQuestions = json?.questions?.length ?? 0
  const nOptionD = (text.match(/"option_d":"[^"]/g) ?? []).length
  check(nQuestions === 3, 'payload có 3 câu (đối chứng)', String(nQuestions))
  check(nOptionD === 3, 'payload có 3 option_d không rỗng (đối chứng)', String(nOptionD))

  // Giờ mới có nghĩa:
  for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
    const n = (text.match(new RegExp(`"${key}"`, 'g')) ?? []).length
    check(n === 0, `KHÔNG có khoá "${key}"`, `${n} lần`)
  }
  check(
    secretExplanation !== '' && !text.includes(secretExplanation),
    'KHÔNG có NỘI DUNG explanation (kiểm giá trị, không chỉ khoá)',
    secretExplanation === '' ? 'fixture thiếu explanation!' : '',
  )
}

console.log('\n══ token xấu: PHẢI 403 và cùng một thông điệp ══')
{
  const bad = await callFn('11111111-2222-3333-4444-555555555555')
  const junk = await callFn('khong-phai-uuid')
  const empty = await callFn(null)
  check(bad.status === 403, 'token không tồn tại → 403', String(bad.status))
  check(junk.status === 403, 'token không phải UUID → 403', String(junk.status))
  check(empty.status === 403, 'token null → 403', String(empty.status))
  check(
    bad.json?.message === junk.json?.message && junk.json?.message === empty.json?.message,
    'cả ba trả CÙNG thông điệp (không cho người dò biết họ đang đúng hướng)',
    bad.json?.message,
  )
  check(!bad.text.includes('question'), 'response lỗi không chứa mảnh đề nào')
}

console.log('\n══ đồng hồ chỉ đóng dấu MỘT LẦN ══')
await resetAttempt()
{
  await callFn(SEED_TOKEN)
  const { data: first } = await admin.from('exam_attempts')
    .select('reading_started_at').eq('id', SEED_ATTEMPT).single()
  await new Promise((r) => setTimeout(r, 1100))
  await callFn(SEED_TOKEN)
  const { data: second } = await admin.from('exam_attempts')
    .select('reading_started_at').eq('id', SEED_ATTEMPT).single()
  check(
    first?.reading_started_at === second?.reading_started_at && first?.reading_started_at !== null,
    'gọi lại KHÔNG reset đồng hồ (reload không phải cách gian lận)',
    `${first?.reading_started_at} vs ${second?.reading_started_at}`,
  )
}

console.log('\n══ đề Reading-only (chưa có audio) ══')
await resetAttempt()
{
  const { json } = await callFn(SEED_TOKEN)
  check(json?.phase === 'reading', 'vào thẳng Reading, không phải Listening', json?.phase)
  // Đề Reading-only → dòng Listening rỗng. `audioSegments` do server dựng từ những
  // group CÓ audio; đề này không có group nào như vậy.
  check(json?.audioSegments?.length === 0, 'audioSegments rỗng (đề Reading-only)',
    String(json?.audioSegments?.length))
  // ĐỐI CHỨNG: field CÓ trong payload, không phải `undefined` vì server bỏ sót.
  check(Array.isArray(json?.audioSegments), 'ĐỐI CHỨNG: audioSegments là mảng, không undefined')
  check(json?.timing?.listeningDeadline === null, 'không có listeningDeadline')
  check(json?.timing?.secondsRemaining === 4500, 'còn 4500s', String(json?.timing?.secondsRemaining))
}

console.log('\n══ đã nộp: trả điểm, KHÔNG trả đề ══')
await resetAttempt({ status: 'submitted', submitted_at: new Date().toISOString(), total_score: 700 })
{
  const { status, text, json } = await callFn(SEED_TOKEN)
  check(status === 200, 'HTTP 200', String(status))
  check(json?.phase === 'submitted', 'phase = submitted', json?.phase)
  check(json?.questions === undefined, 'KHÔNG có mảng questions')
  check(!text.includes('option_a'), 'KHÔNG có option nào')
  check(json?.score?.total === 700, 'trả điểm tổng', String(json?.score?.total))
}

console.log('\n══ token hết hạn / đề chưa publish ══')
await resetAttempt({ expires_at: new Date(Date.now() - 1000).toISOString() })
{
  const { status } = await callFn(SEED_TOKEN)
  check(status === 403, 'quá expires_at mà chưa bắt đầu → 403', String(status))
}
await resetAttempt()
await admin.from('exams').update({ is_published: false }).eq('id', SEED_EXAM)
{
  const { status } = await callFn(SEED_TOKEN)
  check(status === 403, 'đề is_published = false → 403', String(status))
}

await resetAttempt()

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('start-attempt không lộ đáp án'))
