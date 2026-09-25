/**
 * Test `dictation-submit` + `dictation-history` (phase 04) — endpoint GHI thứ hai
 * cho người cầm token định danh, và trang lịch sử luyện nghe điền từ.
 *
 * Bốn việc phải soi kỹ:
 *
 *   1. Chấm đúng bất kể hoa/thường/dấu câu (`normalizeAnswer` mới, C2).
 *   2. 409 `dictation_changed` khi bộ ô server tính KHÁC với `blankCount` client
 *      gửi (GV vừa sửa mẫu/transcript giữa lúc học viên đang làm).
 *   3. 403 gộp khi lượt/đề không thuộc về em đang gọi — KHÔNG phân biệt lý do.
 *   4. Lịch sử: `list` đúng thứ tự + phân trang; `detail` dựng ĐÚNG từ snapshot,
 *      không đổi theo `question_groups` hiện tại (GV sửa mẫu sau khi đã nộp).
 *
 * Chạy: npm run verify:dictation-submit (cần Supabase local đang chạy)
 */
import { createClient } from '@supabase/supabase-js'
import { maskMarkedText, parseMarkedText } from '../src/lib/dictation/marked-text.ts'
import { resolveMarkedText } from '../src/lib/dictation/resolve-dictation-cloze.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const DICTATION_START = `${env.apiUrl}/functions/v1/dictation-start`
const DICTATION_SUBMIT = `${env.apiUrl}/functions/v1/dictation-submit`
const DICTATION_HISTORY = `${env.apiUrl}/functions/v1/dictation-history`

type JoinResponse = { identityToken?: string }
type DictationGroup = { id: string; part: number; orderIndex: number; markedText: string; blankSource: string }
type StartResponse = { groups?: DictationGroup[]; error?: string; message?: string }
type SubmitResponse = {
  attemptId?: string
  markedText?: string
  answers?: string[]
  correct?: boolean[]
  correctCount?: number
  blanksTotal?: number
  durationSeconds?: number
  submittedAt?: string
  error?: string
  message?: string
}
type HistoryListResponse = {
  attempts?: {
    id: string
    examId: string
    examTitle: string
    part: number
    orderIndex: number
    correctCount: number
    blanksTotal: number
    durationSeconds: number
    submittedAt: string
  }[]
  page?: number
  pageSize?: number
  total?: number
  error?: string
}
type HistoryDetailResponse = SubmitResponse & { examTitle?: string; audioPath?: string | null }

async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const start = (body: unknown) => typedPost<StartResponse>(DICTATION_START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(DICTATION_SUBMIT, body)
const history = (body: unknown) => typedPost<HistoryListResponse | HistoryDetailResponse>(DICTATION_HISTORY, body)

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

const TRANSCRIPT =
  'The manager confirmed the meeting was moved to Friday afternoon at the downtown office.'

// Đề chính + một group Part 2 CÓ transcript (đủ để tự đục ≥1 ô).
const exam = await buildExam(admin, teacherId, '[DICT-SUBMIT-TEST] Đề', 2)
async function mkListeningGroup(examId: string, transcript: string, orderIndex: number): Promise<string> {
  const { data, error } = await admin
    .from('question_groups')
    .insert({ exam_id: examId, part: 2, order_index: orderIndex, transcript })
    .select('id')
    .single()
  if (error || !data) throw new Error(`tạo group thất bại: ${error?.message}`)
  return data.id as string
}
const groupId = await mkListeningGroup(exam.examId, TRANSCRIPT, 900)

// Đề Part 5-7 only — không luyện nghe được, dùng để test 404.
const readingOnlyExam = await buildExam(admin, teacherId, '[DICT-SUBMIT-TEST] Chỉ Đọc', 2)

// Đề đã ẩn.
const closedExam = await buildExam(admin, teacherId, '[DICT-SUBMIT-TEST] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)
const closedGroupId = await mkListeningGroup(closedExam.examId, TRANSCRIPT, 900)

async function countRows(table: string): Promise<number> {
  const { count } = await admin.from(table).select('id', { count: 'exact', head: true })
  return count ?? 0
}

try {
  const studentId = await mkStudent('Nguyen Van Dictation Submit')
  await mkStudent('Tran Thi Dictation Khac')

  let token = ''
  let otherToken = ''
  console.log('\n══ practice-join: định danh ══')
  {
    const r = await join({ name: 'Nguyen Van Dictation Submit' })
    check(r.status === 200, 'HTTP 200', String(r.status))
    token = String(r.json?.identityToken ?? '')
    check(token.length > 0, 'có identityToken')

    const rOther = await join({ name: 'Tran Thi Dictation Khac' })
    otherToken = String(rOther.json?.identityToken ?? '')
    check(otherToken.length > 0, 'có identityToken (em khác)')
  }

  // dictation-start trả markedText ĐÃ CHE (`[]`) — đáp án đúng dựng từ CHÍNH hàm
  // server dùng (`resolveMarkedText`), rồi đối chiếu bản che với payload thật.
  const markedText = resolveMarkedText({ transcript: TRANSCRIPT, template: null, groupId }).markedText
  const trueBlanks = parseMarkedText(markedText).filter((t) => t.kind === 'blank')
  const blankCount = trueBlanks.length
  const correctAnswers = trueBlanks.map((b) => b.word)
  console.log('\n══ dictation-start: markedText đã che, cùng bộ ô với bản chấm ══')
  {
    const r = await start({ identityToken: token, examId: exam.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const group = (r.json?.groups ?? []).find((g) => g.id === groupId)
    check(group !== undefined, 'tìm thấy group vừa tạo trong payload')
    check(group?.markedText === maskMarkedText(markedText), 'markedText = bản chấm ĐÃ CHE từ', group?.markedText)
    check(
      correctAnswers.every((w) => !(group?.markedText ?? '').includes(`[${w}]`)),
      'payload lúc làm bài KHÔNG chứa từ đáp án nào trong ô',
    )
    check(blankCount > 0, 'có ít nhất 1 ô để nộp', String(blankCount))
  }

  console.log('\n══ dictation-submit: đáp án ĐÚNG HẾT (kể cả khác hoa/thường/dấu câu) ══')
  let firstAttemptId = ''
  {
    // Trộn hoa/thường + thêm dấu câu rác — normalizeAnswer (C2) phải vẫn tính đúng.
    const noisyAnswers = correctAnswers.map((w, i) =>
      i % 2 === 0 ? w.toUpperCase() + '.' : w.toLowerCase(),
    )
    const r = await submit({
      identityToken: token,
      examId: exam.examId,
      groupId,
      answers: noisyAnswers,
      blankCount,
      durationSeconds: 42,
    })
    check(r.status === 200, 'HTTP 200', `${r.status} ${r.text}`)
    check(r.json?.correctCount === blankCount, `correctCount = ${blankCount} dù có hoa/thường/dấu câu`, String(r.json?.correctCount))
    check(r.json?.blanksTotal === blankCount, 'blanksTotal khớp', String(r.json?.blanksTotal))
    check(
      Array.isArray(r.json?.correct) && r.json!.correct!.every((c) => c === true),
      'mọi ô đều correct = true',
      JSON.stringify(r.json?.correct),
    )
    check(r.json?.durationSeconds === 42, 'durationSeconds trả lại đúng số đã gửi', String(r.json?.durationSeconds))
    check(typeof r.json?.attemptId === 'string', 'trả attemptId')
    firstAttemptId = String(r.json?.attemptId ?? '')

    const { data: row } = await admin
      .from('dictation_attempts')
      .select('student_id, blank_source, correct_count, blanks_total, marked_text')
      .eq('id', firstAttemptId)
      .single()
    check(row?.student_id === studentId, 'hàng ghi ĐÚNG student_id từ identityToken (không phải body)')
    check(row?.blank_source === 'auto', 'blank_source = auto (group chưa có dictation_template)')
    check(row?.marked_text === markedText, 'marked_text lưu ĐÚNG snapshot')
  }

  console.log('\n══ dictation-submit: Làm lại → lượt THỨ HAI, đáp án SAI HẾT ══')
  let secondAttemptId = ''
  {
    const wrongAnswers = correctAnswers.map(() => 'xxxxxxxxxxxx')
    const r = await submit({
      identityToken: token,
      examId: exam.examId,
      groupId,
      answers: wrongAnswers,
      blankCount,
      durationSeconds: 15,
    })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.correctCount === 0, 'correctCount = 0 khi sai hết', String(r.json?.correctCount))
    secondAttemptId = String(r.json?.attemptId ?? '')
    check(secondAttemptId !== '' && secondAttemptId !== firstAttemptId, 'attemptId KHÁC lượt đầu (làm lại = hàng mới)')
  }

  console.log('\n══ dictation-submit: 409 dictation_changed khi blankCount lệch ══')
  {
    const r = await submit({
      identityToken: token,
      examId: exam.examId,
      groupId,
      answers: [...correctAnswers, 'thua-mot-o'],
      blankCount: blankCount + 1,
      durationSeconds: 10,
    })
    check(r.status === 409, 'HTTP 409', String(r.status))
    check(r.json?.error === 'dictation_changed', 'error = dictation_changed', String(r.json?.error))
  }

  console.log('\n══ dictation-submit: validate payload ══')
  {
    const empty = await submit({ identityToken: token, examId: exam.examId, groupId, answers: [], blankCount: 0, durationSeconds: 1 })
    check(empty.status === 400, 'answers rỗng → 400', String(empty.status))

    const tooLong = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: [correctAnswers[0]?.repeat(30) ?? 'x'.repeat(120)],
      blankCount: 1, durationSeconds: 1,
    })
    check(tooLong.status === 400, 'một đáp án > 100 ký tự → 400', String(tooLong.status))

    const tooMany = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: Array.from({ length: 301 }, () => 'a'),
      blankCount: 301, durationSeconds: 1,
    })
    check(tooMany.status === 400, 'answers > 300 phần tử → 400', String(tooMany.status))

    const mismatchCount = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: ['a', 'b'], blankCount: 3, durationSeconds: 1,
    })
    check(mismatchCount.status === 400, 'blankCount khác độ dài answers → 400', String(mismatchCount.status))

    const badDuration = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: correctAnswers, blankCount, durationSeconds: 'khong-phai-so',
    })
    check(badDuration.status === 400, 'durationSeconds không phải số → 400', String(badDuration.status))
  }

  console.log('\n══ dictation-submit: durationSeconds kẹp [0, 10800] ══')
  {
    const negative = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: correctAnswers, blankCount, durationSeconds: -50,
    })
    check(negative.json?.durationSeconds === 0, 'âm → kẹp về 0', String(negative.json?.durationSeconds))

    const huge = await submit({
      identityToken: token, examId: exam.examId, groupId,
      answers: correctAnswers, blankCount, durationSeconds: 999_999,
    })
    check(huge.json?.durationSeconds === 10800, 'quá lớn → kẹp về 10800', String(huge.json?.durationSeconds))
  }

  console.log('\n══ dictation-submit: đề ẩn / đề chỉ Đọc / group sai examId → 404 exam_unavailable ══')
  {
    const closed = await submit({
      identityToken: token, examId: closedExam.examId, groupId: closedGroupId,
      answers: ['x'], blankCount: 1, durationSeconds: 1,
    })
    check(closed.status === 404, 'đề is_disabled=true → 404', String(closed.status))
    check(closed.json?.error === 'exam_unavailable', 'error = exam_unavailable', String(closed.json?.error))

    const wrongExam = await submit({
      identityToken: token, examId: readingOnlyExam.examId, groupId,
      answers: ['x'], blankCount: 1, durationSeconds: 1,
    })
    check(wrongExam.status === 404, 'group KHÔNG thuộc examId gửi lên → 404', String(wrongExam.status))

    const noTranscriptGroupRes = await admin
      .from('question_groups')
      .select('id')
      .eq('exam_id', readingOnlyExam.examId)
      .eq('part', 5)
      .single()
    const readingGroupId = noTranscriptGroupRes.data?.id as string
    const readingPart = await submit({
      identityToken: token, examId: readingOnlyExam.examId, groupId: readingGroupId,
      answers: ['x'], blankCount: 1, durationSeconds: 1,
    })
    check(readingPart.status === 404, 'group Part 5 (không transcript) → 404', String(readingPart.status))
  }

  console.log('\n══ dictation-submit: identityToken rác → 403, KHÔNG ghi gì ══')
  {
    const before = await countRows('dictation_attempts')
    const r = await submit({
      identityToken: 'khong-phai-uuid', examId: exam.examId, groupId,
      answers: correctAnswers, blankCount, durationSeconds: 1,
    })
    check(r.status === 403, 'token rác → 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'error = invalid_identity', String(r.json?.error))
    const after = await countRows('dictation_attempts')
    check(after === before, 'KHÔNG ghi hàng nào khi định danh thất bại', `${before} → ${after}`)
  }

  console.log('\n══ dictation-history?action=list: đúng thứ tự + đúng dữ liệu ══')
  {
    const r = await history({ identityToken: token, action: 'list', page: 1 })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const body = r.json as HistoryListResponse
    check(Array.isArray(body.attempts), 'trả mảng attempts')
    check(body.pageSize === 20, 'pageSize = 20', String(body.pageSize))
    check((body.total ?? 0) >= 2, 'total >= 2 lượt đã nộp', String(body.total))

    const ids = (body.attempts ?? []).map((a) => a.id)
    check(ids.indexOf(secondAttemptId) < ids.indexOf(firstAttemptId), 'mới nhất (lượt thứ hai) đứng TRƯỚC lượt đầu')

    const row = (body.attempts ?? []).find((a) => a.id === firstAttemptId)
    check(typeof row?.examTitle === 'string' && row.examTitle.length > 0, 'examTitle có nội dung', row?.examTitle)
    check(row?.part === 2, 'part đúng', String(row?.part))
    check(row?.blanksTotal === blankCount, 'blanksTotal khớp', String(row?.blanksTotal))
  }

  console.log('\n══ dictation-history?action=detail: dựng ĐÚNG từ snapshot ══')
  {
    // GV sửa transcript SAU khi học viên đã nộp — detail KHÔNG được đổi theo.
    await admin.from('question_groups').update({ transcript: 'Transcript da bi GV sua sau khi nop' }).eq('id', groupId)

    const r = await history({ identityToken: token, action: 'detail', attemptId: firstAttemptId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const body = r.json as HistoryDetailResponse
    check(body.markedText === markedText, 'markedText KHÔNG đổi theo transcript hiện tại (dựng từ snapshot)')
    check(body.correctCount === blankCount, 'correctCount tính lại khớp lúc nộp', String(body.correctCount))
    check(typeof body.examTitle === 'string' && body.examTitle.length > 0, 'có examTitle')
    check(
      body.audioPath === null || (typeof body.audioPath === 'string' && body.audioPath.startsWith('/')),
      'audioPath null hoặc đường dẫn TƯƠNG ĐỐI',
      String(body.audioPath),
    )
  }

  console.log('\n══ dictation-history?action=detail: 403 gộp cho lượt của em khác ══')
  {
    const r = await history({ identityToken: otherToken, action: 'detail', attemptId: firstAttemptId })
    check(r.status === 403, 'lượt của em khác → 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'CÙNG error với token rác (gộp, không lộ lý do)', String(r.json?.error))

    const ghost = await history({ identityToken: token, action: 'detail', attemptId: crypto.randomUUID() })
    check(ghost.status === 403, 'attemptId không tồn tại → 403 (không phải 404)', String(ghost.status))
    check(ghost.text === r.text, 'HAI lý do trả GIỐNG TỪNG BYTE (không lộ oracle)')
  }

  console.log('\n══ dictation-history: is_disabled KHÔNG chặn xem lại lịch sử ══')
  {
    // Lượt đã nộp trên đề exam.examId — bật ẩn đề rồi vẫn phải xem được (§8).
    await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
    const r = await history({ identityToken: token, action: 'detail', attemptId: firstAttemptId })
    check(r.status === 200, 'đề is_disabled=true VẪN xem lại được lượt đã nộp', String(r.status))
    await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)
  }

  console.log('\n══ dictation-history: method/CORS ══')
  {
    const getRes = await fetch(DICTATION_HISTORY, { method: 'GET' })
    check(getRes.status === 405, 'GET → 405', String(getRes.status))
    const optionsRes = await fetch(DICTATION_HISTORY, { method: 'OPTIONS' })
    check(optionsRes.status === 200, 'OPTIONS → 200', String(optionsRes.status))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await admin.from('dictation_attempts').delete().in('student_id', studentIds)
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, readingOnlyExam.examId)
  await cleanupExam(admin, closedExam.examId)
}

process.exit(h.summary('dictation-submit + dictation-history đúng'))
