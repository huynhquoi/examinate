/**
 * Test `practice-history` — action `list`/`detail` cho lịch sử luyện tập của học
 * sinh (phase 02). CLAUDE.md NEVER #1/#2 · phase 02.
 *
 * Tám đối chứng (a-h), soi kỹ hơn phần còn lại:
 *
 *   (a) list của em A KHÔNG chứa attempt_id của em B.
 *   (b) detail lượt em B bằng token em A → 403.
 *   (c) payload detail CÓ correct_answer và CHỈ câu trong đúng scope/parts.
 *   (d) list kèm examId chỉ trả lượt của đề đó.
 *   (e) token rác → 403 (cả list lẫn detail).
 *   (f) bật `is_disabled` KHÔNG chặn detail của lượt ĐÃ NỘP trước đó — quyết định
 *       sản phẩm đã chốt (phase 02, Security Considerations), không phải một gate
 *       bị quên.
 *   (g) `detail.score` của lượt vừa nộp qua `practice-submit` và đọc lại qua
 *       `practice-history?action=detail` cho CÙNG attempt phải khớp TỪNG field —
 *       chứng minh `mapAttemptRowToScore` là MỘT nguồn số duy nhất.
 *   (h) `list` không vượt 200 dòng khi seed > 200 lượt, và sắp `started_at desc`.
 *
 * Chạy: npx tsx scripts/verify-practice-history-fn.ts (cần Supabase local đang chạy)
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`
const HISTORY = `${env.apiUrl}/functions/v1/practice-history`

type JoinResponse = { identityToken?: string; studentName?: string }
type StartResponse = { practiceAttemptId?: string; error?: string }
type SubmitScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}
type SubmitResponse = { score?: SubmitScore; error?: string }
type HistoryAttemptRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  scope: 'full' | 'part'
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
  duration_seconds: number | null
}
type ListResponse = { attempts?: HistoryAttemptRow[]; error?: string }
type DetailQuestion = { id: string; part: number; correct_answer: string }
type DetailResponse = {
  scope?: 'full' | 'part'
  parts?: number[] | null
  score?: SubmitScore
  submittedAt?: string | null
  durationSeconds?: number | null
  startedAt?: string
  questions?: DetailQuestion[]
  error?: string
  message?: string
}

/** Bọc `postFunction` để `json` mang kiểu cụ thể — cùng khuôn `verify-practice-functions.ts`. */
async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

// `postFunction` KHÔNG gửi apikey và KHÔNG gửi Authorization — mọi phép thử dưới
// đây tự nó là bằng chứng `verify_jwt = false` có hiệu lực.
const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)
const list = (body: unknown) => typedPost<ListResponse>(HISTORY, { action: 'list', ...(body as object) })
const detail = (body: unknown) => typedPost<DetailResponse>(HISTORY, { action: 'detail', ...(body as object) })

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []

async function mkStudent(fullName: string): Promise<string> {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id)
  return data!.id as string
}

// Đề chính: 30 câu Part 5 + 1 câu Part 2. `is_disabled` mặc định `false` (hiện
// ngay khi tạo, phase 01 Key Insight 3) — không cần bật tay.
const examMain = await buildExam(admin, teacherId, '[HISTORY-TEST] Đề chính', 30)

// Đề thứ hai — dùng để kiểm `list` lọc đúng theo `examId` (đối chứng d).
const examOther = await buildExam(admin, teacherId, '[HISTORY-TEST] Đề khác', 5)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  await mkStudent('Nguyen Van History A')
  await mkStudent('Tran Thi History B')

  const joinA = await join({ name: 'Nguyen Van History A' })
  const tokenA = String(joinA.json?.identityToken ?? '')
  check(tokenA.length > 0, 'em A có identityToken')

  const joinB = await join({ name: 'Tran Thi History B' })
  const tokenB = String(joinB.json?.identityToken ?? '')
  check(tokenB.length > 0, 'em B có identityToken')

  // ── Fixture: em A nộp scope=part parts=[5] trên examMain (30 câu, đúng hết) ──
  const startA1 = await start({ identityToken: tokenA, examId: examMain.examId, scope: 'part', parts: [5] })
  const attemptA1 = String(startA1.json?.practiceAttemptId ?? '')
  const answersA1: Record<string, string> = {}
  for (let i = 0; i < 30; i++) answersA1[examMain.byNo.get(101 + i)!] = examMain.answerByNo.get(101 + i)!
  const submitA1 = await submit({ identityToken: tokenA, practiceAttemptId: attemptA1, answers: answersA1 })
  check(submitA1.status === 200, 'fixture: em A nộp examMain thành công', String(submitA1.status))

  // ── Fixture: em A nộp một lượt khác trên examOther (dùng cho đối chứng d) ──
  const startA2 = await start({ identityToken: tokenA, examId: examOther.examId, scope: 'full' })
  const attemptA2 = String(startA2.json?.practiceAttemptId ?? '')
  const submitA2 = await submit({ identityToken: tokenA, practiceAttemptId: attemptA2, answers: {} })
  check(submitA2.status === 200, 'fixture: em A nộp examOther thành công', String(submitA2.status))

  // ── Fixture: em B nộp một lượt trên examMain (dùng cho đối chứng a/b) ──
  const startB1 = await start({ identityToken: tokenB, examId: examMain.examId, scope: 'part', parts: [5] })
  const attemptB1 = String(startB1.json?.practiceAttemptId ?? '')
  const submitB1 = await submit({ identityToken: tokenB, practiceAttemptId: attemptB1, answers: {} })
  check(submitB1.status === 200, 'fixture: em B nộp examMain thành công', String(submitB1.status))

  // ── Fixture: em B MỞ nhưng CHƯA NỘP một lượt khác (dùng cho Requirements: lượt
  // chưa nộp → 403, không nằm trong 8 đối chứng a-h nhưng vẫn là Success Criteria) ──
  const startBUnsubmitted = await start({
    identityToken: tokenB, examId: examOther.examId, scope: 'full',
  })
  const attemptBUnsubmitted = String(startBUnsubmitted.json?.practiceAttemptId ?? '')
  check(attemptBUnsubmitted.length > 0, 'fixture: em B có lượt CHƯA NỘP trên examOther')

  // ── (a) list của em A KHÔNG chứa attempt_id của em B ──────────────────────
  console.log('\n══ (a) list của em A KHÔNG chứa attempt_id của em B ══')
  {
    const r = await list({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.attempts ?? []).map((a) => a.attempt_id)
    check(ids.includes(attemptA1), 'list em A CÓ attempt_id của chính em A (examMain)')
    check(ids.includes(attemptA2), 'list em A CÓ attempt_id của chính em A (examOther)')
    check(!ids.includes(attemptB1), 'list em A KHÔNG chứa attempt_id của em B')
    check(!ids.includes(attemptBUnsubmitted), 'list em A KHÔNG chứa lượt (chưa nộp) của em B')
  }

  // ── (b) detail lượt em B bằng token em A → 403 ────────────────────────────
  console.log('\n══ (b) detail lượt em B bằng token em A → 403 ══')
  let garbageDetailText = ''
  {
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptB1 })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'error = invalid_identity', String(r.json?.error))
    garbageDetailText = r.text
  }

  // ── (c) payload detail CÓ correct_answer, CHỈ câu trong đúng scope ────────
  console.log('\n══ (c) payload detail CÓ correct_answer, ĐÚNG phạm vi đã luyện ══')
  {
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.scope === 'part', 'scope = "part"', String(r.json?.scope))
    check(JSON.stringify(r.json?.parts) === JSON.stringify([5]), 'parts = [5]', JSON.stringify(r.json?.parts))
    const questions = r.json?.questions ?? []
    check(questions.length === 30, 'ĐÚNG 30 câu (đếm, không chỉ grep) — luyện Part 5 nhận 30, không 200', String(questions.length))
    check(questions.every((q) => q.part === 5), 'MỌI câu đều thuộc Part 5, không lệch part khác')
    check(questions.every((q) => typeof q.correct_answer === 'string'), 'MỌI câu đều có correct_answer (đúng thiết kế)')
    // Phase 03: payload detail thêm durationSeconds/startedAt.
    check(typeof r.json?.durationSeconds === 'number', 'có durationSeconds (số)', String(r.json?.durationSeconds))
    check(typeof r.json?.startedAt === 'string', 'có startedAt')
  }

  // ── (d) list kèm examId chỉ trả lượt của đề đó ────────────────────────────
  console.log('\n══ (d) list kèm examId chỉ trả lượt của đề đó ══')
  {
    const r = await list({ identityToken: tokenA, examId: examMain.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attempts = r.json?.attempts ?? []
    check(attempts.length > 0, 'có ít nhất 1 lượt trả về')
    check(attempts.every((a) => a.exam_id === examMain.examId), 'MỌI lượt đều thuộc examMain')
    check(!attempts.some((a) => a.attempt_id === attemptA2), 'lượt của examOther KHÔNG lọt vào (dù cùng em A)')

    const badExamId = await list({ identityToken: tokenA, examId: 'khong-phai-uuid' })
    check(badExamId.status === 400, 'examId sai dạng → 400', String(badExamId.status))
  }

  // ── (e) token rác → 403 (list lẫn detail) ─────────────────────────────────
  console.log('\n══ (e) token rác → 403 ══')
  {
    const listGarbage = await list({ identityToken: 'khong-phai-uuid' })
    check(listGarbage.status === 403, 'list: token rác → 403', String(listGarbage.status))
    check(listGarbage.json?.error === 'invalid_identity', 'list: error = invalid_identity')

    const detailGarbage = await detail({ identityToken: 'khong-phai-uuid', practiceAttemptId: attemptA1 })
    check(detailGarbage.status === 403, 'detail: token rác → 403', String(detailGarbage.status))
    check(detailGarbage.json?.error === 'invalid_identity', 'detail: error = invalid_identity')

    const missingToken = await list({})
    check(missingToken.status === 403, 'thiếu identityToken → 403', String(missingToken.status))

    // Requirements: lượt CHƯA NỘP → 403, CÙNG thông điệp với các lý do từ chối khác
    // (không nằm trong 8 đối chứng a-h, nhưng là Success Criteria của phase).
    const detailUnsubmitted = await detail({ identityToken: tokenB, practiceAttemptId: attemptBUnsubmitted })
    check(detailUnsubmitted.status === 403, 'detail lượt CHƯA NỘP → 403', String(detailUnsubmitted.status))
    check(detailUnsubmitted.text === garbageDetailText, 'CÙNG message với các lý do từ chối khác (gộp làm một)')
  }

  // ── (f) bật is_disabled KHÔNG chặn detail của lượt ĐÃ NỘP ─────────────────
  console.log('\n══ (f) bật is_disabled KHÔNG chặn detail của lượt ĐÃ NỘP ══')
  {
    await admin.from('exams').update({ is_disabled: true }).eq('id', examMain.examId)
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    check(r.status === 200, 'detail VẪN 200 sau khi bật is_disabled (quyết định đã chốt)', String(r.status))
    check((r.json?.questions ?? []).length === 30, 'payload vẫn nguyên vẹn 30 câu')

    // list cũng không bị ảnh hưởng — cùng nguyên tắc.
    const listAfterToggle = await list({ identityToken: tokenA, examId: examMain.examId })
    check(listAfterToggle.status === 200, 'list VẪN 200 sau khi bật is_disabled', String(listAfterToggle.status))

    // Tắt lại để không ảnh hưởng các đối chứng sau (không bắt buộc, nhưng sạch sẽ).
    await admin.from('exams').update({ is_disabled: false }).eq('id', examMain.examId)
  }

  // ── (g) score của practice-submit và practice-history?action=detail KHỚP ──
  console.log('\n══ (g) detail.score KHỚP TỪNG field với score lúc practice-submit ══')
  {
    const fromSubmit = submitA1.json?.score
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    const fromDetail = r.json?.score
    check(typeof fromSubmit === 'object' && fromSubmit !== null, 'submit trả có score')
    check(typeof fromDetail === 'object' && fromDetail !== null, 'detail trả có score')
    check(fromSubmit?.rawCorrect === fromDetail?.rawCorrect, 'rawCorrect khớp', `${fromSubmit?.rawCorrect} vs ${fromDetail?.rawCorrect}`)
    check(fromSubmit?.rawTotal === fromDetail?.rawTotal, 'rawTotal khớp', `${fromSubmit?.rawTotal} vs ${fromDetail?.rawTotal}`)
    check(
      fromSubmit?.scaledListening === fromDetail?.scaledListening,
      'scaledListening khớp',
      `${fromSubmit?.scaledListening} vs ${fromDetail?.scaledListening}`,
    )
    check(
      fromSubmit?.scaledReading === fromDetail?.scaledReading,
      'scaledReading khớp',
      `${fromSubmit?.scaledReading} vs ${fromDetail?.scaledReading}`,
    )
    check(fromSubmit?.total === fromDetail?.total, 'total khớp', `${fromSubmit?.total} vs ${fromDetail?.total}`)
    check(
      JSON.stringify(fromSubmit) === JSON.stringify(fromDetail),
      'toàn bộ object score GIỐNG NHAU TỪNG BYTE (JSON.stringify)',
      `${JSON.stringify(fromSubmit)} vs ${JSON.stringify(fromDetail)}`,
    )
  }

  // ── (h) list không vượt 200 dòng, sắp started_at desc ─────────────────────
  console.log('\n══ (h) list KHÔNG vượt 200 dòng khi seed > 200 lượt, sắp started_at desc ══')
  {
    const studentBulkId = await mkStudent('HS History Bulk Limit')
    const joinBulk = await join({ name: 'HS History Bulk Limit' })
    const tokenBulk = String(joinBulk.json?.identityToken ?? '')

    const BULK_COUNT = 205
    const now = Date.now()
    const bulkRows = Array.from({ length: BULK_COUNT }, (_, i) => ({
      exam_id: examMain.examId,
      student_id: studentBulkId,
      scope: 'full' as const,
      parts: null,
      started_at: new Date(now - i * 60_000).toISOString(),
      submitted_at: new Date(now - i * 60_000 + 1_000).toISOString(),
      raw_correct: 1,
      raw_total: 31,
    }))
    const { error: bulkError } = await admin.from('practice_attempts').insert(bulkRows)
    if (bulkError) throw new Error(`seed bulk practice_attempts thất bại: ${bulkError.message}`)

    const r = await list({ identityToken: tokenBulk })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attempts = r.json?.attempts ?? []
    check(attempts.length === 200, 'list KHÔNG vượt 200 dòng dù seed 205 lượt', String(attempts.length))

    const startedAtMs = attempts.map((a) => new Date(a.started_at).getTime())
    const isDescending = startedAtMs.every((t, idx) => idx === 0 || startedAtMs[idx - 1] >= t)
    check(isDescending, 'list sắp xếp started_at DESC')

    // 200 dòng trả về phải là 200 dòng MỚI NHẤT (i = 0..199) — 5 dòng cũ nhất
    // (i = 200..204) không được lọt vào.
    const oldestKept = Math.min(...startedAtMs)
    const oldest5CutoffMs = now - 200 * 60_000
    check(oldestKept >= oldest5CutoffMs, '200 dòng giữ lại là 200 dòng MỚI NHẤT, không phải 200 dòng bất kỳ')
  }

  // ── (i) phase 03, Key Insight 6: sắp theo submitted_at (nulls last), KHÔNG còn
  // theo started_at — started_at giờ BẤT BIẾN nên một lượt mở RẤT LÂU rồi mới nộp
  // vẫn phải lên gần đầu (theo lúc NỘP), và lượt CÒN DỞ (chưa nộp) phải rớt CUỐI
  // dù mở gần đây nhất trong hai lượt.
  console.log('\n══ (i) list sắp theo submitted_at desc (nulls last), không còn theo started_at ══')
  {
    // Kết quả `mkStudent` không dùng trực tiếp — gọi để tạo học sinh + tự đăng ký
    // dọn dẹp (đẩy vào `studentIds`), định danh lại qua `join` như mọi test khác.
    await mkStudent('HS History KI6 Order')
    const joinOrder = await join({ name: 'HS History KI6 Order' })
    const tokenOrder = String(joinOrder.json?.identityToken ?? '')

    // Lượt A: mở RẤT LÂU rồi (backdate started_at 10 ngày), nộp NGAY BÂY GIỜ.
    const startA = await start({ identityToken: tokenOrder, examId: examMain.examId, scope: 'part', parts: [5] })
    const attemptOrderA = String(startA.json?.practiceAttemptId ?? '')
    const { error: backdateError } = await admin
      .from('practice_attempts')
      .update({ started_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() })
      .eq('id', attemptOrderA)
    if (backdateError) throw new Error(`backdate started_at thất bại: ${backdateError.message}`)
    const submitA = await submit({ identityToken: tokenOrder, practiceAttemptId: attemptOrderA, answers: {} })
    check(submitA.status === 200, 'fixture (i): lượt A (mở 10 ngày trước) nộp thành công', String(submitA.status))

    // Lượt B: mở NGAY BÂY GIỜ (gần hơn A rất nhiều xét theo started_at), nhưng
    // CÒN DỞ — không nộp.
    const startB = await start({ identityToken: tokenOrder, examId: examMain.examId, scope: 'full' })
    const attemptOrderB = String(startB.json?.practiceAttemptId ?? '')
    check(attemptOrderB.length > 0, 'fixture (i): lượt B mở, còn dở (không nộp)')

    const r = await list({ identityToken: tokenOrder })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.attempts ?? []).map((a) => a.attempt_id)
    const idxA = ids.indexOf(attemptOrderA)
    const idxB = ids.indexOf(attemptOrderB)
    check(idxA !== -1 && idxB !== -1, 'cả hai lượt A và B đều có trong list')
    check(
      idxA < idxB,
      'lượt A (mở lâu, vừa NỘP) đứng TRƯỚC lượt B (mở gần đây, CÒN DỞ) — sắp theo submitted_at, không theo started_at',
      `idxA=${idxA}, idxB=${idxB}`,
    )

    const rowB = (r.json?.attempts ?? []).find((a) => a.attempt_id === attemptOrderB)
    check(rowB?.duration_seconds === null, 'lượt B (chưa nộp) → duration_seconds NULL', String(rowB?.duration_seconds))
  }

  console.log('\n══ Không có student_id nào đọc từ body request ══')
  {
    const listSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/list-action.ts', import.meta.url), 'utf8'),
    )
    const detailSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/detail-action.ts', import.meta.url), 'utf8'),
    )
    const indexSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/index.ts', import.meta.url), 'utf8'),
    )
    for (const [name, src] of [['index.ts', indexSrc], ['list-action.ts', listSrc], ['detail-action.ts', detailSrc]] as const) {
      check(!src.includes('body.studentId'), `${name}: KHÔNG có "body.studentId"`)
    }
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  // practice_attempts CASCADE khi xoá student — dọn student TRƯỚC đề (FK restrict
  // trên exam_id, cùng thứ tự bắt buộc như các suite khác).
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, examMain.examId)
  await cleanupExam(admin, examOther.examId)
}

process.exit(h.summary('practice-history đúng — list/detail an toàn, score một nguồn duy nhất'))
