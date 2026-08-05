/**
 * E2E link lớp: nhập tên → làm bài → nộp → thi lại. ĐƯỜNG NỐI, không phải từng mảnh.
 *
 * ─── VÌ SAO CẦN, KHI ĐÃ CÓ 3 SUITE KHÁC ────────────────────────────────────
 *
 * `test:join-link` test RPC. `verify:join-exam` test Edge Function. `verify:link-status`
 * test logic hiển thị. KHÔNG suite nào chứng minh rằng token do `join-exam` trả về
 * THẬT SỰ dùng được để làm và nộp bài — mà đó là chỗ hỏng thầm lặng nhất: mọi phép
 * thử xanh trong khi học sinh không vào được, và không có gì báo.
 *
 * Nên file này đi trọn đường HỌC SINH đi, qua đúng những Edge Function thật:
 *   join-exam → start-attempt → sync-answers → submit-attempt
 *
 * Và nó grep MỌI response trên đường đó tìm `correct_answer` / `explanation` — cửa vào
 * mới không được mở thêm một lối ra nào cho NEVER #1.
 *
 * Chạy: npm run verify:join-flow
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const fn = (name: string) => `${env.apiUrl}/functions/v1/${name}`

/** Mọi response trên đường đi, để grep bí mật một lần ở cuối. */
const seen: { label: string; text: string }[] = []
async function call(name: string, body: unknown, label: string) {
  const r = await postFunction(fn(name), body)
  seen.push({ label, text: r.text })
  return r
}

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []

async function mkStudent(fullName: string) {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, class_label: 'JOINFLOW', created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id)
  return data!.id as string
}

async function mkLink(examId: string, maxUses: number) {
  const { data, error } = await admin
    .from('exam_links')
    .insert({
      exam_id: examId,
      max_uses: maxUses,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    })
    .select('id, slug, uses')
    .single()
  if (error) throw new Error(`tạo link thất bại: ${error.message}`)
  return data! as { id: string; slug: string; uses: number }
}

const usesOf = async (linkId: string) => {
  const { data } = await admin.from('exam_links').select('uses').eq('id', linkId).single()
  return data?.uses as number | undefined
}

const attemptOf = async (token: string) => {
  const { data } = await admin
    .from('exam_attempts')
    .select('id, status, rejoin_count, link_id, scaled_reading, total_score')
    .eq('token', token)
    .single()
  return data
}

const exam = await buildExam(admin, teacherId, '[JOINFLOW] Đề Reading-only 3 câu', 3)

try {
  // ── 1. Seed ───────────────────────────────────────────────────────────────
  await mkStudent('Tran Van Joinflow')
  await mkStudent('Le Thi Joinflow')
  const link = await mkLink(exam.examId, 2)

  // ── 2. Nhập tên → token → token đó phải MỞ ĐƯỢC ĐỀ ───────────────────────
  console.log('\n══ 1) nhập tên → nhận token ══')
  const joinA = await call('join-exam', { slug: link.slug, name: 'Tran Van Joinflow' }, 'join A')
  check(joinA.status === 200, 'join-exam 200', String(joinA.status))
  const tokenA = String(joinA.json?.token ?? '')
  check(tokenA !== '', 'có token')
  check((await usesOf(link.id)) === 1, 'uses = 1', String(await usesOf(link.id)))

  console.log('\n══ 2) token mở được đề (ĐƯỜNG NỐI) ══')
  const started = await call('start-attempt', { token: tokenA }, 'start-attempt A')
  check(started.status === 200, 'start-attempt 200', String(started.status))
  // `questions` là mảng TOP-LEVEL trong payload, không lồng trong `groups` — xem
  // `_shared/session-payload.ts`.
  const questions = (started.json?.questions ?? []) as unknown[]
  const groups = (started.json?.groups ?? []) as unknown[]
  check(questions.length === 3, 'trả đủ 3 câu Part 5', `${questions.length} câu`)
  check(groups.length > 0, 'có group để render', `${groups.length} group`)
  check(started.json?.phase === 'reading', 'vào thẳng phần Đọc (đề không có audio)', String(started.json?.phase))

  // ── 3. Làm bài → nộp → CÓ ĐIỂM ───────────────────────────────────────────
  console.log('\n══ 3) làm bài rồi nộp ══')
  // Trả lời ĐÚNG cả 3 câu để điểm khác 0 — raw = 0 thì "có chấm" và "chưa chấm" trông
  // giống nhau ở mọi con số.
  const answers: Record<string, string> = {}
  for (const no of [101, 102, 103]) {
    answers[exam.byNo.get(no)!] = exam.answerByNo.get(no)!
  }

  const synced = await call('sync-answers', { token: tokenA, answers }, 'sync-answers A')
  check(synced.status === 200, 'sync-answers 200', String(synced.status))
  check(synced.json?.syncedCount === 3, 'server nhận 3 đáp án', String(synced.json?.syncedCount))

  const submitted = await call('submit-attempt', { token: tokenA, answers }, 'submit-attempt A')
  check(submitted.status === 200, 'submit-attempt 200', String(submitted.status))
  const rawReading = (submitted.json?.score as { rawReading?: number } | undefined)?.rawReading
  check(rawReading === 3, 'raw_reading = 3 (đúng cả 3 câu)', String(rawReading))

  const graded = await attemptOf(tokenA)
  check(graded?.status === 'submitted', 'attempt chuyển sang submitted', String(graded?.status))
  // Đề Reading-only cố ý để `total_score` NULL (HANDOFF §4.21) — điểm nằm ở section.
  check(graded?.scaled_reading !== null, 'có điểm quy đổi Reading', String(graded?.scaled_reading))
  check(graded?.total_score === null, 'Reading-only → total_score NULL, đúng thiết kế', String(graded?.total_score))

  // ── 4. Nhập lại tên → CÙNG bài, không tiêu thêm lượt ─────────────────────
  console.log('\n══ 4) nhập lại tên trên CÙNG link ══')
  const rejoin = await call('join-exam', { slug: link.slug, name: 'Tran Van Joinflow' }, 'rejoin A')
  check(rejoin.json?.token === tokenA, 'CÙNG token — về đúng bài cũ', String(rejoin.json?.token))
  check(rejoin.json?.rejoined === true, 'rejoined = true', String(rejoin.json?.rejoined))
  check((await usesOf(link.id)) === 1, 'uses VẪN 1 — resume không tiêu lượt', String(await usesOf(link.id)))
  check((await attemptOf(tokenA))?.rejoin_count === 1, 'rejoin_count = 1', String((await attemptOf(tokenA))?.rejoin_count))

  // ── 5. Em thứ hai ────────────────────────────────────────────────────────
  console.log('\n══ 5) em thứ hai dùng nốt lượt ══')
  const joinB = await call('join-exam', { slug: link.slug, name: 'Le Thi Joinflow' }, 'join B')
  check(joinB.status === 200, 'join 200', String(joinB.status))
  check(joinB.json?.token !== tokenA, 'token KHÁC em A', String(joinB.json?.token))
  check((await usesOf(link.id)) === 2, 'uses = 2/2', String(await usesOf(link.id)))

  // ── 6. Người lạ ──────────────────────────────────────────────────────────
  console.log('\n══ 6) tên không có trong danh sách ══')
  const stranger = await call('join-exam', { slug: link.slug, name: 'Nguoi La Hoan Toan' }, 'join lạ')
  check(stranger.status === 404, 'HTTP 404', String(stranger.status))
  check(stranger.json?.error === 'name_not_in_roster', 'name_not_in_roster', String(stranger.json?.error))
  check(!stranger.text.includes('Joinflow'), 'message không liệt kê tên nào trong roster')

  // ── 7. Thi lại: link MỚI cho cùng đề ─────────────────────────────────────
  //
  // Đây là lý do khoá một-attempt-một-em theo LINK chứ không theo ĐỀ. Trigger
  // `protect_submitted_attempt` chặn xoá bài đã nộp ở MỌI role, nên khoá theo đề là em
  // đã nộp thì VĨNH VIỄN không thi lại được và GV không có đường cứu.
  console.log('\n══ 7) thi lại bằng link mới ══')
  const link2 = await mkLink(exam.examId, 5)
  const retake = await call('join-exam', { slug: link2.slug, name: 'Tran Van Joinflow' }, 'retake A')
  check(retake.status === 200, 'join 200', String(retake.status))
  check(retake.json?.token !== tokenA, 'token MỚI — bài thi lại', String(retake.json?.token))
  check(retake.json?.rejoined === false, 'rejoined = false', String(retake.json?.rejoined))
  check((await usesOf(link2.id)) === 1, 'link mới uses = 1', String(await usesOf(link2.id)))
  check((await attemptOf(tokenA))?.status === 'submitted', 'bài đã nộp CÒN NGUYÊN', String((await attemptOf(tokenA))?.status))

  const retakeStart = await call('start-attempt', { token: String(retake.json?.token) }, 'start-attempt retake')
  check(retakeStart.status === 200, 'bài thi lại mở được đề', String(retakeStart.status))

  // ── 8. NEVER #1 trên toàn bộ đường đi ────────────────────────────────────
  console.log('\n══ 8) không lối ra nào cho đáp án ══')
  for (const { label, text } of seen) {
    check(!/correct_answer/i.test(text), `${label}: không có correct_answer`)
    check(!/explanation/i.test(text), `${label}: không có explanation`)
  }
  // ĐỐI CHỨNG: phép grep trên chỉ có nghĩa nếu nó CHẠY trên payload thật, không phải
  // trên chuỗi rỗng — đúng bẫy HANDOFF §2 (mọi phép "không có X" xanh trên 503 rỗng).
  check(seen.length >= 8, 'đã grep đủ các chặng', `${seen.length} response`)
  check(
    seen.some((s) => s.text.length > 500),
    'ĐỐI CHỨNG: có response payload thật (không phải toàn chuỗi rỗng)',
    `dài nhất ${Math.max(...seen.map((s) => s.text.length))} ký tự`,
  )

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  // Thứ tự BẮT BUỘC: attempt → link → student → đề (FK restrict cả ba chặng). Hạ
  // `status` trước khi xoá attempt: trigger `protect_submitted_attempt` chặn xoá bài đã
  // nộp ở MỌI role, và `.delete()` của supabase-js thất bại ÂM THẦM.
  await admin.from('exam_attempts').update({ status: 'expired' }).eq('exam_id', exam.examId)
  await admin.from('exam_attempts').delete().eq('exam_id', exam.examId)
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('luồng link lớp đúng từ đầu tới cuối'))
