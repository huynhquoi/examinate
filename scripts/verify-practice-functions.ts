/**
 * Test 4 Edge Function luyện tập: `practice-join`, `practice-hub`, `practice-start`,
 * `practice-submit`. CLAUDE.md NEVER #1 · phase 02.
 *
 * `practice-submit` là LỐI RA THỨ BA của `correct_answer` (sau `get-result` và
 * `edit-exam?action=read`) — soi kỹ hơn phần còn lại của file này:
 *
 *   1. `filterToParts` theo scope PHẢI đúng — luyện Part 5 mà trả cả 200 câu là
 *      hỏng nặng nhất có thể xảy ra. Đếm số câu, không chỉ grep khoá.
 *   2. Ba lý do từ chối (token rác / lượt của em khác / lượt không tồn tại) PHẢI
 *      gộp thành CÙNG một 403, cùng message.
 *   3. `practice-start` PHẢI không có `correct_answer`/`explanation`/`transcript`.
 *
 * Chạy: npm run verify:practice-fn
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import {
  addAudioPart,
  cleanupScoreConversion,
  fakeScaled,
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
const HUB = `${env.apiUrl}/functions/v1/practice-hub`
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`
const PRACTICE_EXAM = `${env.apiUrl}/functions/v1/practice-exam`

/**
 * Chỉ những field script này thật sự đọc — không mô tả cả payload.
 *
 * `postFunction` trả `json: Record<string, unknown> | null`: index signature giá
 * trị `unknown` khiến chuỗi optional-chaining kiểu `r.json?.score?.rawTotal` gãy ở
 * TypeScript (`unknown` xuyên qua `?.` bị thu hẹp về `{}`, không phải lỗi thật).
 * Khai kiểu tường minh cho từng response tránh việc đó, và làm test tự tài liệu
 * hoá luôn hợp đồng JSON.
 */
type JoinResponse = { identityToken?: string; studentName?: string; error?: string }
type HubExam = {
  id: string
  title: string
  tags: { id: string; name: string }[]
  parts: number[]
  hasListening: boolean
  questionCount: number
}
type HubResponse = {
  studentName?: string
  tags?: { id: string; name: string }[]
  exams?: HubExam[]
  page?: number
  pageSize?: number
  total?: number
  error?: string
}
type PracticeExamDetail = {
  id: string
  title: string
  tags: { id: string; name: string }[]
  parts: number[]
  hasListening: boolean
  questionCount: number
}
type PracticeExamDetailResponse = { exam?: PracticeExamDetail; error?: string; message?: string }
type PracticeExamAnswersResponse = {
  groups?: { part: number; transcript: string | null }[]
  questions?: { part: number; correct_answer: string; explanation: string | null }[]
  error?: string
  message?: string
}
type StartResponse = {
  practiceAttemptId?: string
  questions?: { part: number }[]
  timeLimitSeconds?: number | null
  startedAt?: string
  elapsedSeconds?: number
  intro?: unknown
  timing?: unknown
  savedAnswers?: unknown
  error?: string
}
type SubmitScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}
type SubmitResponse = {
  scope?: string
  parts?: number[] | null
  score?: SubmitScore
  submittedAt?: string | null
  durationSeconds?: number | null
  startedAt?: string
  questions?: { part: number; correct_answer: string; id: string }[]
}

/** Bọc `postFunction` để `json` mang kiểu cụ thể thay vì `Record<string, unknown>`. */
async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

// `postFunction` KHÔNG gửi apikey và KHÔNG gửi Authorization — mọi phép thử dưới
// đây tự nó là bằng chứng `verify_jwt = false` có hiệu lực cho cả 4 function.
const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const hub = (body: unknown) => typedPost<HubResponse>(HUB, body)
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)
const practiceExamDetail = (body: unknown) =>
  typedPost<PracticeExamDetailResponse>(PRACTICE_EXAM, { action: 'detail', ...(body as object) })
const practiceExamAnswers = (body: unknown) =>
  typedPost<PracticeExamAnswersResponse>(PRACTICE_EXAM, { action: 'answers', ...(body as object) })

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []
// Gán trong try, dọn trong finally — khai ở scope ngoài cả hai để finally thấy được.
let hubTagId = ''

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

// Đề chính: 30 câu Part 5 + 1 câu Part 2, KHÔNG audio (Reading-only). `is_disabled`
// mặc định `false` (hiện ngay khi tạo, phase 01 Key Insight 3) — không cần bật tay.
const exam = await buildExam(admin, teacherId, '[PRACTICE-TEST] Đề luyện tập', 30)

// Đề đã ẩn — GV bật `is_disabled` tay, khác mặc định.
const closedExam = await buildExam(admin, teacherId, '[PRACTICE-TEST] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

// Đề CÓ Listening, cho nhánh scope=full "total là số tra bảng".
const fullExam = await buildExam(admin, teacherId, '[PRACTICE-TEST] Có audio', 5)
await addAudioPart(admin, fullExam.examId, 1)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  await mkStudent('Nguyen Van A')
  await mkStudent('Tran Thi B')

  // ── practice-join ──────────────────────────────────────────────────────────
  console.log('\n══ practice-join: tên khớp roster ══')
  let tokenA = ''
  {
    const r = await join({ name: 'Nguyen Van A' })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(typeof r.json?.identityToken === 'string', 'có identityToken')
    check(r.json?.studentName === 'Nguyen Van A', 'studentName lấy từ roster', String(r.json?.studentName))
    tokenA = String(r.json?.identityToken ?? '')

    const again = await join({ name: '  nguyen   VAN a ' })
    check(again.json?.identityToken === tokenA, 'chuẩn hoá tên → CÙNG token', String(again.json?.identityToken))
  }

  let tokenB = ''
  {
    const r = await join({ name: 'Tran Thi B' })
    tokenB = String(r.json?.identityToken ?? '')
    check(typeof tokenB === 'string' && tokenB.length > 0, 'em thứ hai cũng có token')
  }

  console.log('\n══ practice-join: tên không khớp / dữ liệu rác ══')
  {
    const r = await join({ name: 'Khong Co Ai Ten Nay' })
    check(r.status === 404, 'HTTP 404', String(r.status))
    check(r.json?.error === 'name_not_in_roster', 'name_not_in_roster', String(r.json?.error))
    check(!r.text.includes('Nguyen Van A'), 'message KHÔNG liệt kê tên nào trong roster')
    check(!r.text.includes('Tran Thi B'), 'message KHÔNG gợi ý tên gần giống')

    // Sai dạng: rỗng / chỉ khoảng trắng / quá dài — CÙNG mã với tên không khớp
    // (spec: "sai dạng → name_not_in_roster, không nói rõ vì sao" — cố ý không
    // phân biệt được với người gọi).
    for (const [label, name] of [
      ['tên rỗng', ''],
      ['tên chỉ khoảng trắng', '   '],
      ['tên 5000 ký tự', 'x'.repeat(5000)],
      ['tên là số', 42],
      ['thiếu name', undefined],
    ] as [string, unknown][]) {
      const rr = await join({ name })
      check(rr.status === 404, `${label} → 404, không tới DB`, String(rr.status))
      check(rr.json?.error === 'name_not_in_roster', `${label} → name_not_in_roster`, String(rr.json?.error))
    }

    const raw = await fetch(JOIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ khong phai json',
    })
    check(raw.status === 400, 'bytes không parse được JSON → 400', String(raw.status))
  }

  // ── practice-hub: contract mới — phân trang, lọc tag, tìm, listeningOnly ────
  console.log('\n══ practice-hub ══')
  {
    const junk = await hub({ identityToken: 'khong-phai-uuid' })
    check(junk.status === 403, 'token rác → 403, KHÔNG 500', String(junk.status))
    const missing = await hub({})
    check(missing.status === 403, 'thiếu identityToken → 403', String(missing.status))

    const r = await hub({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.studentName === 'Nguyen Van A', 'trả đúng studentName')
    check(r.json?.page === 1, 'page mặc định = 1', String(r.json?.page))
    check(r.json?.pageSize === 20, 'pageSize = 20', String(r.json?.pageSize))
    check((r.json?.tags ?? []).some((t) => t.name === 'TOEIC'), 'tags của thanh lọc có tag TOEIC (seed)')

    // Cô lập khỏi mọi đề khác trong DB bằng tiền tố fixture — cùng khuôn
    // exam-tags-and-hub-page.sql.
    const scoped = await hub({ identityToken: tokenA, q: '[PRACTICE-TEST]' })
    check(scoped.status === 200, 'lọc theo q: HTTP 200', String(scoped.status))
    const scopedIds = (scoped.json?.exams ?? []).map((e) => e.id)
    check(scopedIds.includes(exam.examId), 'q khớp tiền tố → CÓ đề Reading-only')
    check(scopedIds.includes(fullExam.examId), 'q khớp tiền tố → CÓ đề có audio')
    check(!scopedIds.includes(closedExam.examId), 'đề is_disabled=true → KHÔNG xuất hiện dù q khớp')
    check(scoped.json?.total === 2, 'total đúng 2 (đề ẩn không tính)', String(scoped.json?.total))

    const mine = (scoped.json?.exams ?? []).find((e) => e.id === exam.examId)
    check(
      JSON.stringify(mine?.parts) === JSON.stringify([2, 5]),
      'parts đúng distinct part của đề (2 và 5)',
      JSON.stringify(mine?.parts),
    )
    check(mine?.hasListening === false, 'hasListening = false (đề không có group audio)')
    check(mine?.questionCount === 31, 'questionCount = 31 (30 Part5 + 1 Part2)', String(mine?.questionCount))
    check(Array.isArray(mine?.tags) && mine.tags.length === 0, 'đề chưa gán tag nào → tags: []')

    const withAudio = (scoped.json?.exams ?? []).find((e) => e.id === fullExam.examId)
    check(withAudio?.hasListening === true, 'đề có group audio → hasListening = true')

    // ── listeningOnly ─────────────────────────────────────────────────────────
    const onlyAudio = await hub({ identityToken: tokenA, q: '[PRACTICE-TEST]', listeningOnly: true })
    const onlyAudioIds = (onlyAudio.json?.exams ?? []).map((e) => e.id)
    check(
      onlyAudioIds.length === 1 && onlyAudioIds[0] === fullExam.examId,
      'listeningOnly: CHỈ đề có audio',
      JSON.stringify(onlyAudioIds),
    )
    check(onlyAudio.json?.total === 1, 'listeningOnly: total = 1', String(onlyAudio.json?.total))

    // ── tagId ─────────────────────────────────────────────────────────────────
    const { data: tagRow, error: tagError } = await admin
      .from('tags')
      .insert({ name: '[PRACTICE-TEST] Tag riêng' })
      .select('id')
      .single()
    if (tagError) throw new Error(`tạo tag test thất bại: ${tagError.message}`)
    hubTagId = tagRow!.id as string
    const { error: examTagError } = await admin
      .from('exam_tags')
      .insert({ exam_id: exam.examId, tag_id: hubTagId })
    if (examTagError) throw new Error(`gán tag test thất bại: ${examTagError.message}`)

    const byTag = await hub({ identityToken: tokenA, tagId: hubTagId })
    const byTagIds = (byTag.json?.exams ?? []).map((e) => e.id)
    check(
      byTagIds.length === 1 && byTagIds[0] === exam.examId,
      'lọc theo tagId: CHỈ đề mang tag đó',
      JSON.stringify(byTagIds),
    )
    check(
      (byTag.json?.exams?.[0]?.tags ?? []).some((t) => t.id === hubTagId),
      'đề trả về mang đúng tag vừa gán',
    )

    // Trang vượt total: 0 hàng khớp OFFSET → total KHÔNG suy được từ hàng nào (vì
    // không còn hàng nào để đính `count(*) over()` — Key Insight 4). Đây là hành
    // vi THIẾT KẾ, không phải bug: frontend thấy exams=[] + page>1 thì tự thay URL
    // về page=1 rồi gọi lại, lúc đó total mới đúng.
    const overshoot = await hub({ identityToken: tokenA, q: '[PRACTICE-TEST]', page: 5 })
    check(overshoot.status === 200, 'trang vượt total: vẫn HTTP 200', String(overshoot.status))
    check((overshoot.json?.exams ?? []).length === 0, 'trang vượt total: exams rỗng')
    check(overshoot.json?.total === 0, 'trang vượt total: total = 0 (0 hàng, không có gì để suy total thật)')

    // ── dạng dữ liệu sai → 400, KHÔNG 500 ──────────────────────────────────────
    for (const [label, body] of [
      ['page = 0', { identityToken: tokenA, page: 0 }],
      ['page thập phân', { identityToken: tokenA, page: 1.5 }],
      ['page là chuỗi', { identityToken: tokenA, page: 'abc' }],
      ['tagId không phải UUID', { identityToken: tokenA, tagId: 'khong-phai-uuid' }],
      ['q quá dài (>100)', { identityToken: tokenA, q: 'x'.repeat(101) }],
      ['listeningOnly không phải boolean', { identityToken: tokenA, listeningOnly: 'yes' }],
    ] as [string, unknown][]) {
      const rr = await hub(body)
      check(rr.status === 400, `${label} → 400, KHÔNG 500`, String(rr.status))
    }

    const raw = await fetch(HUB, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'khong phai json',
    })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))
  }

  // ── practice-exam: action=detail ────────────────────────────────────────────
  console.log('\n══ practice-exam: action=detail ══')
  {
    const junk = await practiceExamDetail({ identityToken: 'khong-phai-uuid', examId: exam.examId })
    check(junk.status === 403, 'identityToken rác → 403', String(junk.status))

    const r = await practiceExamDetail({ identityToken: tokenA, examId: exam.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.exam?.id === exam.examId, 'trả đúng exam.id')
    check(r.json?.exam?.title === '[PRACTICE-TEST] Đề luyện tập', 'trả đúng title')
    check(
      JSON.stringify(r.json?.exam?.parts) === JSON.stringify([2, 5]),
      'parts đúng [2,5]',
      JSON.stringify(r.json?.exam?.parts),
    )
    check(r.json?.exam?.hasListening === false, 'hasListening = false')
    check(r.json?.exam?.questionCount === 31, 'questionCount = 31', String(r.json?.exam?.questionCount))
    check(Array.isArray(r.json?.exam?.tags), 'tags là mảng')

    const notFound = await practiceExamDetail({ identityToken: tokenA, examId: crypto.randomUUID() })
    const closed = await practiceExamDetail({ identityToken: tokenA, examId: closedExam.examId })
    check(notFound.status === 404, 'examId không tồn tại → 404', String(notFound.status))
    check(closed.status === 404, 'is_disabled=true → 404', String(closed.status))
    check(notFound.json?.error === 'exam_unavailable', 'error = exam_unavailable', String(notFound.json?.error))
    check(notFound.text === closed.text, 'HAI lý do trả response GIỐNG NHAU TỪNG BYTE')

    const badExamId = await practiceExamDetail({ identityToken: tokenA, examId: 'khong-phai-uuid' })
    check(badExamId.status === 400, 'examId không phải UUID → 400', String(badExamId.status))

    const badAction = await typedPost<PracticeExamDetailResponse>(PRACTICE_EXAM, {
      identityToken: tokenA, examId: exam.examId, action: 'banana',
    })
    check(badAction.status === 400, 'action lạ → 400', String(badAction.status))

    const missingAction = await typedPost<PracticeExamDetailResponse>(PRACTICE_EXAM, {
      identityToken: tokenA, examId: exam.examId,
    })
    check(missingAction.status === 400, 'thiếu action → 400', String(missingAction.status))

    const raw = await fetch(PRACTICE_EXAM, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'khong phai json',
    })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))
  }

  // ── practice-exam: action=answers ───────────────────────────────────────────
  console.log('\n══ practice-exam: action=answers ══')
  {
    const junk = await practiceExamAnswers({ identityToken: 'khong-phai-uuid', examId: exam.examId })
    check(junk.status === 403, 'identityToken rác → 403', String(junk.status))

    const r = await practiceExamAnswers({ identityToken: tokenA, examId: exam.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const questions = r.json?.questions ?? []
    check(questions.length === 31, 'ĐÚNG 31 câu trả về (đếm, không chỉ grep)', String(questions.length))
    check(
      questions.every((q) => typeof q.correct_answer === 'string'),
      'MỌI câu đều có correct_answer (đúng thiết kế — KHÔNG lọc theo scope nào)',
    )
    check(Array.isArray(r.json?.groups) && (r.json?.groups ?? []).length > 0, 'có groups')

    const notFound = await practiceExamAnswers({ identityToken: tokenA, examId: crypto.randomUUID() })
    const closed = await practiceExamAnswers({ identityToken: tokenA, examId: closedExam.examId })
    check(notFound.status === 404, 'examId không tồn tại → 404', String(notFound.status))
    check(closed.status === 404, 'is_disabled=true → 404', String(closed.status))
    check(notFound.text === closed.text, 'HAI lý do trả response GIỐNG NHAU TỪNG BYTE')

    const badExamId = await practiceExamAnswers({ identityToken: tokenA, examId: 'khong-phai-uuid' })
    check(badExamId.status === 400, 'examId không phải UUID → 400', String(badExamId.status))
  }

  // ── practice-start ───────────────────────────────────────────────────────────
  console.log('\n══ practice-start: PRACTICE_CLOSED gộp hai lý do ══')
  {
    const notFound = await start({
      identityToken: tokenA, examId: crypto.randomUUID(), scope: 'full',
    })
    const closed = await start({ identityToken: tokenA, examId: closedExam.examId, scope: 'full' })
    check(notFound.status === 403, 'examId không tồn tại → 403', String(notFound.status))
    check(closed.status === 403, 'is_disabled=true → 403', String(closed.status))
    check(notFound.json?.error === 'practice_closed', 'practice_closed', String(notFound.json?.error))
    check(notFound.text === closed.text, 'HAI lý do trả response GIỐNG NHAU TỪNG BYTE')
  }

  console.log('\n══ practice-start: dạng dữ liệu sai → 4xx, KHÔNG 500 ══')
  {
    const badExamId = await start({ identityToken: tokenA, examId: 'khong-phai-uuid', scope: 'full' })
    check(badExamId.status === 400, 'examId không phải UUID → 400', String(badExamId.status))

    const badScope = await start({ identityToken: tokenA, examId: exam.examId, scope: 'banana' })
    check(badScope.status === 400, 'scope lạ → 400', String(badScope.status))

    const badPartsType = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'part', parts: '5',
    })
    check(badPartsType.status === 400, 'parts không phải mảng → 400', String(badPartsType.status))

    const badPartsElement = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'part', parts: ['5'],
    })
    check(badPartsElement.status === 400, 'parts có phần tử không phải số → 400', String(badPartsElement.status))

    // scope='part': dạng dữ liệu vẫn bị chặn ở EF (lưới an toàn trước CHECK DB).
    const badTimer = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5], selfTimerSeconds: 20000,
    })
    check(badTimer.status === 400, 'scope=part, selfTimerSeconds ngoài 60..10800 → 400', String(badTimer.status))

    // scope='full': KHÔNG validate selfTimerSeconds (phase 03) — RPC bỏ qua hẳn giá
    // trị này, self_timer_seconds luôn ghi cứng 7200 bất kể client gửi gì.
    const fullWithWildTimer = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'full', selfTimerSeconds: 20000,
    })
    check(
      fullWithWildTimer.status === 200,
      'scope=full, selfTimerSeconds ngoài range → VẪN 200 (không validate)',
      String(fullWithWildTimer.status),
    )
    check(
      fullWithWildTimer.json?.timeLimitSeconds === 7200,
      'scope=full: timeLimitSeconds luôn 7200, bỏ qua giá trị client gửi (20000)',
      String(fullWithWildTimer.json?.timeLimitSeconds),
    )

    // elapsedSeconds: đồng hồ SERVER từ started_at — client neo đồng hồ full test vào
    // số này, nên F5 giữa bài không được thêm 120 phút mới (CLAUDE.md §6).
    const fullId = String(fullWithWildTimer.json?.practiceAttemptId ?? '')
    const fresh = fullWithWildTimer.json?.elapsedSeconds
    check(typeof fresh === 'number' && fresh >= 0 && fresh <= 5, 'lượt vừa mở: elapsedSeconds ≈ 0', String(fresh))
    await admin
      .from('practice_attempts')
      .update({ started_at: new Date(Date.now() - 3600_000).toISOString() })
      .eq('id', fullId)
    const resumed = await start({ identityToken: tokenA, examId: exam.examId, scope: 'full' })
    const el = resumed.json?.elapsedSeconds
    check(resumed.json?.practiceAttemptId === fullId, 'mở lại lượt full dở 1 giờ → CÙNG lượt')
    check(typeof el === 'number' && el >= 3600 && el <= 3610, 'mở lại lượt full dở 1 giờ → elapsedSeconds ≈ 3600', String(el))
    // Trả started_at về now() — các phép thử sau (kẹp duration) không phụ thuộc mốc này.
    await admin.from('practice_attempts').update({ started_at: new Date().toISOString() }).eq('id', fullId)

    const raw = await fetch(START, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'khong phai json',
    })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))

    // BAD_SCOPE / PART_EMPTY dịch cùng một message (bảng mã lỗi phase 02).
    const scopeFullWithPart = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'full', parts: [5],
    })
    check(scopeFullWithPart.status === 400, 'scope=full kèm parts → 400 (BAD_SCOPE)', String(scopeFullWithPart.status))
    const partEmpty = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [6],
    })
    check(partEmpty.status === 400, 'part rỗng trong đề (Part 6) → 400 (PART_EMPTY)', String(partEmpty.status))
    const oneOfManyEmpty = await start({
      identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5, 6],
    })
    check(
      oneOfManyEmpty.status === 400,
      'một trong nhiều part rỗng (5 có câu, 6 không) → VẪN 400 (PART_EMPTY)',
      String(oneOfManyEmpty.status),
    )
  }

  console.log('\n══ practice-start: scope=part parts=[5] → đúng 30 câu ══')
  let attemptPart5 = ''
  {
    const r = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5] })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(typeof r.json?.practiceAttemptId === 'string', 'có practiceAttemptId')
    attemptPart5 = String(r.json?.practiceAttemptId ?? '')

    const questions = (r.json?.questions ?? []) as { part: number }[]
    check(questions.length === 30, 'đúng 30 câu', String(questions.length))
    check(questions.every((q) => q.part === 5), 'groups/questions TOÀN part 5')

    check(r.json?.timeLimitSeconds === null, 'scope=part, không gửi selfTimerSeconds → timeLimitSeconds mặc định null')
    check(typeof r.json?.startedAt === 'string', 'có startedAt')
    check(r.json?.intro === undefined, 'KHÔNG có intro (khác session-payload)')
    check(r.json?.timing === undefined, 'KHÔNG có timing')
    check(r.json?.savedAnswers === undefined, 'KHÔNG có savedAnswers')

    // Lối ra bí mật — grep cả khoá lẫn kiểm đối chứng có đề thật.
    for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
      check(!new RegExp(`"${key}"`).test(r.text), `practice-start KHÔNG có khoá "${key}"`)
    }

    // Gọi lại (resume) → CÙNG attempt id, không sinh hàng mới.
    const again = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5] })
    check(again.json?.practiceAttemptId === attemptPart5, 'gọi lại (resume) → CÙNG attempt id')
  }

  // ── practice-submit ──────────────────────────────────────────────────────────
  console.log('\n══ practice-submit: chấm scope=part, lọc đúng phạm vi ══')
  {
    const answers: Record<string, string> = {}
    for (let i = 0; i < 24; i++) answers[exam.byNo.get(101 + i)!] = exam.answerByNo.get(101 + i)!
    // Trộn thêm một key KHÔNG phải UUID và một key thuộc Part 2 (ngoài scope) —
    // M1: EF phải lọc key theo UUID_RE trước khi gọi RPC, và RPC tự lọc theo scope.
    answers['khong-phai-uuid'] = 'A'
    answers[exam.byNo.get(7)!] = 'A' // câu Part 2 — ngoài scope 'part'=5

    const r = await submit({
      identityToken: tokenA, practiceAttemptId: attemptPart5, answers,
    })
    check(r.status === 200, 'HTTP 200 dù answers có key rác', String(r.status))
    check(r.json?.scope === 'part', 'scope trả về đúng "part"')
    check(JSON.stringify(r.json?.parts) === JSON.stringify([5]), 'parts trả về đúng [5]', JSON.stringify(r.json?.parts))
    check(r.json?.score?.rawTotal === 30, 'rawTotal = 30 (đúng phạm vi part 5)', String(r.json?.score?.rawTotal))
    check(r.json?.score?.rawCorrect === 24, 'rawCorrect = 24 (câu Part 2 KHÔNG được tính)', String(r.json?.score?.rawCorrect))
    check(r.json?.score?.total === null, 'scope=part → total NULL (NEVER #9)', String(r.json?.score?.total))
    check(r.json?.score?.scaledListening === null, 'scaledListening NULL')
    check(r.json?.score?.scaledReading === null, 'scaledReading NULL')

    const questions = (r.json?.questions ?? []) as { part: number; correct_answer: string; id: string }[]
    check(questions.length === 30, 'ĐÚNG 30 câu trả về (đếm, không chỉ grep)', String(questions.length))
    check(questions.every((q) => q.part === 5), 'KHÔNG có câu nào của part khác')
    check(!questions.some((q) => q.id === exam.byNo.get(7)), 'câu Part 2 KHÔNG lọt vào payload')
    check(questions.every((q) => typeof q.correct_answer === 'string'), 'MỌI câu đều có correct_answer (đúng thiết kế)')

    const submittedAtFirst = r.json?.submittedAt
    // Nộp lại lần 2 với đáp án KHÁC — idempotent: số không đổi.
    const again = await submit({
      identityToken: tokenA, practiceAttemptId: attemptPart5,
      answers: { [exam.byNo.get(101)!]: 'Z' },
    })
    check(again.json?.score?.rawCorrect === 24, 'nộp lại lần 2 → rawCorrect KHÔNG đổi')
    check(again.json?.submittedAt === submittedAtFirst, 'submittedAt KHÔNG đổi')
  }

  // Kẹp CHI TIẾT (âm/quá trần/vượt elapsed thật) đã có bộ test riêng ở
  // `supabase/tests/practice-mode.sql` (C6-C9, SQL trực tiếp) — ở đây chỉ chứng
  // minh ĐƯỜNG DÂY end-to-end: EF nhận `durationSeconds`, truyền đúng xuống RPC,
  // trả lại trong response, và idempotent giống mọi field khác.
  console.log('\n══ practice-submit: durationSeconds — nhận, kẹp theo started_at, trả lại ══')
  {
    const startRes = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5] })
    const attemptId = String(startRes.json?.practiceAttemptId ?? '')
    check(attemptId !== '', 'có practiceAttemptId cho phép thử durationSeconds')

    // Backdate started_at: độ trễ mạng thật của HTTP call (có thể dưới 1s) làm
    // elapsed=0 che mất mọi giá trị durationSeconds gửi lên nếu không backdate —
    // cùng kỹ thuật với `practice-mode.sql`.
    const { error: backdateError } = await admin
      .from('practice_attempts')
      .update({ started_at: new Date(Date.now() - 120_000).toISOString() })
      .eq('id', attemptId)
    if (backdateError) throw new Error(`backdate started_at thất bại: ${backdateError.message}`)

    const r = await submit({
      identityToken: tokenA, practiceAttemptId: attemptId, answers: {}, durationSeconds: 90,
    })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(
      r.json?.durationSeconds === 90,
      'durationSeconds=90 (< elapsed backdate 120s, < trần 10800) đi thẳng qua',
      String(r.json?.durationSeconds),
    )
    check(typeof r.json?.startedAt === 'string', 'submit cũng trả startedAt')

    const again = await submit({
      identityToken: tokenA, practiceAttemptId: attemptId, answers: {}, durationSeconds: 1,
    })
    check(
      again.json?.durationSeconds === 90,
      'nộp lại với durationSeconds khác (1) → VẪN 90 (idempotent, không chấm lại)',
      String(again.json?.durationSeconds),
    )

    const badShape = await submit({
      identityToken: tokenA, practiceAttemptId: attemptId, answers: {}, durationSeconds: 'abc',
    })
    check(badShape.status === 400, 'durationSeconds là chuỗi → 400, KHÔNG 500', String(badShape.status))
  }

  // Sinh ra vì feedback "cho chọn nhiều part để luyện cùng lúc, trộn được luôn" —
  // đề fixture chỉ có đúng Part 2 (1 câu, Nghe) + Part 5 (30 câu, Đọc), nên
  // parts=[2,5] vừa test tròn Nghe+Đọc vừa test "chọn hết part của đề" KHÔNG tự
  // biến thành scope=full (total vẫn phải NULL).
  console.log('\n══ practice-start + submit: NHIỀU part cùng lúc, trộn Nghe+Đọc (parts=[5,2]) ══')
  {
    // Thứ tự KHÔNG sắp (5 trước 2) — RPC phải tự chuẩn hoá thành [2,5].
    const r = await start({ identityToken: tokenB, examId: exam.examId, scope: 'part', parts: [5, 2] })
    check(r.status === 200, 'practice-start HTTP 200', String(r.status))
    const attemptMulti = String(r.json?.practiceAttemptId ?? '')

    const startQuestions = (r.json?.questions ?? []) as { part: number }[]
    check(startQuestions.length === 31, 'practice-start: đúng 31 câu (1 Part2 + 30 Part5)', String(startQuestions.length))
    check(
      startQuestions.every((q) => q.part === 2 || q.part === 5),
      'practice-start: chỉ Part 2 hoặc Part 5, không part khác',
    )

    const answers: Record<string, string> = { [exam.byNo.get(7)!]: exam.answerByNo.get(7)! }
    for (let i = 0; i < 24; i++) answers[exam.byNo.get(101 + i)!] = exam.answerByNo.get(101 + i)!

    const sub = await submit({ identityToken: tokenB, practiceAttemptId: attemptMulti, answers })
    check(sub.status === 200, 'practice-submit HTTP 200', String(sub.status))
    check(sub.json?.scope === 'part', 'scope VẪN là "part" (không tự thành full)')
    check(
      JSON.stringify(sub.json?.parts) === JSON.stringify([2, 5]),
      'parts trả về đã chuẩn hoá thành [2,5] (đầu vào là [5,2])',
      JSON.stringify(sub.json?.parts),
    )
    check(sub.json?.score?.rawTotal === 31, 'rawTotal = 31 (1 Part2 + 30 Part5)', String(sub.json?.score?.rawTotal))
    check(sub.json?.score?.rawCorrect === 25, 'rawCorrect = 25 (q7 + 24 câu Part5 đúng)', String(sub.json?.score?.rawCorrect))
    check(sub.json?.score?.total === null, 'nhiều part (không phải full) → total VẪN NULL dù phủ hết đề (NEVER #9)')
    check(sub.json?.score?.scaledListening === null, 'scaledListening NULL')
    check(sub.json?.score?.scaledReading === null, 'scaledReading NULL')

    const subQuestions = (sub.json?.questions ?? []) as { part: number; correct_answer: string }[]
    check(subQuestions.length === 31, 'practice-submit: ĐÚNG 31 câu trả về (đếm)', String(subQuestions.length))
    check(
      subQuestions.every((q) => q.part === 2 || q.part === 5),
      'practice-submit: chỉ Part 2 hoặc Part 5, không part khác',
    )
  }

  console.log('\n══ practice-submit: 403 gộp (token rác / em khác / lượt không tồn tại) ══')
  {
    const garbage = await submit({
      identityToken: 'khong-phai-uuid', practiceAttemptId: attemptPart5, answers: {},
    })
    check(garbage.status === 403, 'identityToken rác → 403', String(garbage.status))

    // Bắt đầu MỘT lượt mới cho em A rồi thử nộp bằng identityToken của em B.
    const startForA = await start({ identityToken: tokenA, examId: exam.examId, scope: 'full' })
    const attemptForA = String(startForA.json?.practiceAttemptId ?? '')
    const wrongOwner = await submit({
      identityToken: tokenB, practiceAttemptId: attemptForA, answers: {},
    })
    check(wrongOwner.status === 403, 'identityToken của em KHÁC → 403', String(wrongOwner.status))
    check(wrongOwner.text === garbage.text, 'CÙNG message với token rác (gộp làm một)')

    const noSuchAttempt = await submit({
      identityToken: tokenA, practiceAttemptId: crypto.randomUUID(), answers: {},
    })
    check(noSuchAttempt.status === 403, 'practiceAttemptId không tồn tại → 403', String(noSuchAttempt.status))
    check(noSuchAttempt.text === garbage.text, 'CÙNG message với token rác (ba lý do gộp một)')

    // Dọn attempt scope=full vừa mượn tạm — nộp cho sạch để không vướng CHECK.
    await submit({ identityToken: tokenA, practiceAttemptId: attemptForA, answers: {} })
  }

  console.log('\n══ practice-submit: answers dạng sai → 4xx, KHÔNG 500 ══')
  {
    const startTmp = await start({ identityToken: tokenB, examId: exam.examId, scope: 'part', parts: [5] })
    const tmpAttempt = String(startTmp.json?.practiceAttemptId ?? '')

    for (const [label, answers] of [
      ['answers là mảng', [1, 2, 3]],
      ['answers là chuỗi', 'khong phai object'],
      ['answers là số', 42],
      ['answers là null', null],
    ] as [string, unknown][]) {
      const r = await submit({ identityToken: tokenB, practiceAttemptId: tmpAttempt, answers })
      check(r.status === 400, `${label} → 400, KHÔNG 500`, String(r.status))
    }

    // Trần số key (một đề ≤ 200 câu, trần 210) — chặn body phình vô hạn.
    const tooMany: Record<string, string> = {}
    for (let i = 0; i < 211; i++) tooMany[crypto.randomUUID()] = 'A'
    const big = await submit({ identityToken: tokenB, practiceAttemptId: tmpAttempt, answers: tooMany })
    check(big.status === 400, 'answers 211 key → 400 (quá trần 210)', String(big.status))

    const raw = await fetch(SUBMIT, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'khong phai json',
    })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))

    // Dọn: nộp thật để attempt không treo mãi ở trạng thái mở.
    await submit({ identityToken: tokenB, practiceAttemptId: tmpAttempt, answers: {} })
  }

  console.log('\n══ practice-submit: scope=full, đề CÓ Listening → total tra bảng ══')
  {
    const startFull = await start({ identityToken: tokenB, examId: fullExam.examId, scope: 'full' })
    const attemptFull = String(startFull.json?.practiceAttemptId ?? '')
    const answers: Record<string, string> = {}
    for (let i = 0; i < 5; i++) answers[fullExam.byNo.get(101 + i)!] = fullExam.answerByNo.get(101 + i)!

    const r = await submit({ identityToken: tokenB, practiceAttemptId: attemptFull, answers })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.score?.rawTotal === 6, 'rawTotal = 6 (5 Part5 + 1 Part2)', String(r.json?.score?.rawTotal))
    check(r.json?.score?.rawCorrect === 5, 'rawCorrect = 5', String(r.json?.score?.rawCorrect))
    check(r.json?.score?.scaledListening === fakeScaled(0), 'scaledListening tra bảng (0 câu nghe đúng)', String(r.json?.score?.scaledListening))
    check(r.json?.score?.scaledReading === fakeScaled(5), 'scaledReading tra bảng', String(r.json?.score?.scaledReading))
    check(
      r.json?.score?.total === fakeScaled(0) + fakeScaled(5),
      'total = listening + reading, TRA BẢNG (NEVER #9, không phải raw×5)',
      String(r.json?.score?.total),
    )
    const questions = (r.json?.questions ?? []) as unknown[]
    check(questions.length === 6, 'scope=full → toàn bộ 6 câu của đề', String(questions.length))
  }

  console.log('\n══ practice-submit: scope=full, đề Reading-only → total NULL ══')
  {
    const startFull = await start({ identityToken: tokenA, examId: exam.examId, scope: 'full' })
    const attemptFull = String(startFull.json?.practiceAttemptId ?? '')
    const answers: Record<string, string> = { [exam.byNo.get(101)!]: exam.answerByNo.get(101)! }

    const r = await submit({ identityToken: tokenA, practiceAttemptId: attemptFull, answers })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.score?.total === null, 'total = NULL (đề không có Listening)', String(r.json?.score?.total))
    check(r.json?.score?.scaledListening === null, 'scaledListening = NULL')
    check(r.json?.score?.scaledReading !== null, 'ĐỐI CHỨNG: scaledReading vẫn có số', String(r.json?.score?.scaledReading))
  }

  console.log('\n══ log không chứa tên học sinh nào (kiểm qua response, không phải log Supabase) ══')
  {
    const r = await start({ identityToken: 'khong-phai-uuid', examId: exam.examId, scope: 'full' })
    check(!r.text.includes('Nguyen Van A'), 'response lỗi practice-start không chứa tên học sinh')
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  // practice_attempts CASCADE khi xoá student — dọn student TRƯỚC đề (FK restrict
  // trên exam_id, cùng thứ tự bắt buộc ở mọi suite dựng lượt luyện tập).
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  // Xoá tag TRƯỚC đề: `exam_tags.tag_id` cascade khi tag bị xoá, nên thứ tự
  // không bắt buộc — nhưng xoá tag trước vẫn rõ ràng hơn (dọn thứ mình tạo thêm
  // trước, dọn fixture gốc sau).
  if (hubTagId) await admin.from('tags').delete().eq('id', hubTagId)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
  await cleanupExam(admin, fullExam.examId)
}

process.exit(h.summary('4 Edge Function luyện tập + practice-exam đúng'))
