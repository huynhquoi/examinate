import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { addAudioPart } from './lib/grading-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const SEGMENTS = `${env.apiUrl}/functions/v1/dictation-segments`
const START = `${env.apiUrl}/functions/v1/dictation-start`
const SUBMIT = `${env.apiUrl}/functions/v1/dictation-submit`

type Segment = {
  groupId: string
  examId: string
  examTitle: string
  part: number
  seq: number
  audioDurationSeconds: number | null
  attempts: number
  best: { correct: number; total: number } | null
}
type ProgressRow = { examId: string; done: number; total: number; nextGroupId: string | null }
type ProgressResponse = { progress?: ProgressRow[]; error?: string }
type SegmentsResponse = { segments?: Segment[]; page?: number; pageSize?: number; total?: number; error?: string }

async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}
const segments = (body: unknown) => typedPost<SegmentsResponse>(SEGMENTS, body)

const progressOf = (body: unknown) => typedPost<ProgressResponse>(SEGMENTS, { action: 'exam-progress', ...(body as object) })
const PROGRESS_KEYS = new Set(['examId', 'done', 'total', 'nextGroupId'])

const ALLOWED_KEYS = new Set([
  'groupId', 'examId', 'examTitle', 'part', 'seq', 'audioDurationSeconds', 'attempts', 'best',
])
const TRANSCRIPT_P1 = 'The technician replaced the broken projector before the afternoon seminar.'
const TRANSCRIPT_P3 = 'M-Au  Zebra-unique-phrase for the part three conversation about quarterly budgets.'

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []
const exam = await buildExam(admin, teacherId, '[SEG-FN-TEST] Đề', 2)
const closedExam = await buildExam(admin, teacherId, '[SEG-FN-TEST] Đã ẩn', 2)

async function mkStudent(fullName: string): Promise<void> {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id as string)
}

async function setTranscript(examId: string, part: number, transcript: string): Promise<string> {
  const { data, error } = await admin
    .from('question_groups')
    .select('id')
    .eq('exam_id', examId)
    .eq('part', part)
    .eq('order_index', 900 + part)
    .single()
  if (error || !data) throw new Error(`không thấy group part ${part}: ${error?.message ?? '?'}`)
  const { error: upErr } = await admin.from('question_groups').update({ transcript }).eq('id', data.id)
  if (upErr) throw new Error(`gắn transcript thất bại: ${upErr.message}`)
  return data.id as string
}

await addAudioPart(admin, exam.examId, 1, 8)
await addAudioPart(admin, exam.examId, 3, 41)
const p1Group = await setTranscript(exam.examId, 1, TRANSCRIPT_P1)
const p3Group = await setTranscript(exam.examId, 3, TRANSCRIPT_P3)

await addAudioPart(admin, closedExam.examId, 1, 8)
await setTranscript(closedExam.examId, 1, TRANSCRIPT_P1)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

const attemptCount = async () =>
  (await admin.from('dictation_attempts').select('id', { count: 'exact', head: true })).count ?? 0

// Walk pages so assertions do not depend on how much real data the local DB holds.
async function findMine(token: string, extra: Record<string, unknown> = {}): Promise<Segment[]> {
  const found: Segment[] = []
  for (let page = 1; page <= 60; page++) {
    const r = await segments({ identityToken: token, page, ...extra })
    if (r.status !== 200) throw new Error(`dictation-segments ${r.status}: ${r.text}`)
    for (const s of r.json?.segments ?? []) {
      if (s.examId === exam.examId || s.examId === closedExam.examId) found.push(s)
    }
    if (page * (r.json?.pageSize ?? 20) >= (r.json?.total ?? 0)) break
  }
  return found
}

try {
  await mkStudent('Nguyen Van Segments')

  let token = ''
  {
    const r = await typedPost<{ identityToken?: string }>(JOIN, { name: 'Nguyen Van Segments' })
    check(r.status === 200, 'practice-join 200', String(r.status))
    token = String(r.json?.identityToken ?? '')
  }

  console.log('\n══ dictation-segments: shape + tập đoạn ══')
  const countBefore = await attemptCount()
  {
    const r = await segments({ identityToken: token })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.pageSize === 20, 'pageSize = 20', String(r.json?.pageSize))
    check(r.json?.page === 1 && typeof r.json?.total === 'number', 'có page + total')
    check((r.json?.segments?.length ?? 0) <= 20, '<= 20 đoạn mỗi trang')
    for (const s of r.json?.segments ?? []) {
      const extra = Object.keys(s).filter((k) => !ALLOWED_KEYS.has(k))
      check(extra.length === 0, 'mỗi đoạn chỉ có khoá trong allowlist', extra.join(','))
    }

    const mine = await findMine(token)
    check(mine.some((s) => s.groupId === p1Group && s.part === 1 && s.seq === 1), 'đoạn Part 1 của đề test có mặt, seq = 1')
    check(mine.some((s) => s.groupId === p3Group && s.part === 3 && s.seq === 1), 'đoạn Part 3 của đề test có mặt, seq = 1')
    check(!mine.some((s) => s.examId === closedExam.examId), 'đề ẩn: đoạn biến mất (NEVER #8)')
    check(!mine.some((s) => s.part === 5), 'không có Part 5')
    const p1 = mine.find((s) => s.groupId === p1Group)
    check(p1?.attempts === 0 && p1?.best === null, 'đoạn chưa làm: attempts 0, best null')
    check(p1?.audioDurationSeconds === 8, 'audioDurationSeconds đúng', String(p1?.audioDurationSeconds))

    console.log('\n══ KHÔNG lộ transcript (đối chứng ÂM + DƯƠNG) ══')
    const wide = await segments({ identityToken: token, page: 1 })
    for (const key of ['transcript', 'dictation_template', 'correct_answer', 'explanation']) {
      check(!new RegExp(`"${key}"`).test(wide.text), `payload KHÔNG có khoá "${key}"`)
    }
    const all = (await findMine(token)).map((s) => JSON.stringify(s)).join('')
    check(!all.includes('Zebra-unique-phrase') && !all.includes('technician'), 'JSON các đoạn test không chứa chuỗi transcript')
    const start = await typedPost<{ groups?: unknown[] }>(START, { identityToken: token, examId: exam.examId })
    check(
      ['technician', 'broken', 'projector', 'afternoon', 'seminar'].filter((w) => start.text.includes(w)).length >= 3,
      'ĐỐI CHỨNG DƯƠNG: dictation-start (cổng transcript duy nhất) có chứa chữ của transcript',
    )
    check(start.status === 200 && (start.json?.groups?.length ?? 0) >= 2, 'link đoạn đầu mở được qua dictation-start')
  }

  console.log('\n══ lọc part / chưa làm / ghép với nộp bài ══')
  {
    const p3 = await findMine(token, { part: 3 })
    check(p3.length >= 1 && p3.every((s) => s.part === 3), 'part=3 chỉ trả Part 3')

    const start = await typedPost<{ groups?: { id: string; markedText: string }[] }>(START, {
      identityToken: token,
      examId: exam.examId,
    })
    const g = (start.json?.groups ?? []).find((x) => x.id === p1Group)
    const blanks = (g?.markedText.match(/\[\]/g) ?? []).length
    const sub = await typedPost<{ correctCount?: number; blanksTotal?: number }>(SUBMIT, {
      identityToken: token,
      examId: exam.examId,
      groupId: p1Group,
      answers: Array.from({ length: blanks }, () => 'sai'),
      blankCount: blanks,
      durationSeconds: 20,
    })
    check(sub.status === 200, 'dictation-submit 200', `${sub.status} ${sub.text}`)

    const after = await findMine(token)
    const s = after.find((x) => x.groupId === p1Group)
    check(s?.attempts === 1 && s?.best?.total === blanks, 'đoạn đã nộp: attempts 1, best có tổng ô', JSON.stringify(s))
    const todo = await findMine(token, { unattemptedOnly: true })
    check(!todo.some((x) => x.groupId === p1Group), 'unattemptedOnly loại đoạn đã làm')
    check(todo.some((x) => x.groupId === p3Group), 'unattemptedOnly vẫn giữ đoạn chưa làm')
  }

  console.log('\n══ action exam-progress ══')
  {
    await mkStudent('Tran Thi Progress Khac')
    const other = await typedPost<{ identityToken?: string }>(JOIN, { name: 'Tran Thi Progress Khac' })
    const otherToken = String(other.json?.identityToken ?? '')
    const ids = [exam.examId, closedExam.examId]

    const r = await progressOf({ identityToken: token, examIds: ids })
    check(r.status === 200, 'exam-progress 200', `${r.status} ${r.text}`)
    for (const row of r.json?.progress ?? []) {
      const extra = Object.keys(row).filter((k) => !PROGRESS_KEYS.has(k))
      check(extra.length === 0, 'mỗi hàng tiến độ chỉ có khoá trong allowlist', extra.join(','))
    }
    for (const key of ['transcript', 'dictation_template', 'correct_answer', 'explanation']) {
      check(!new RegExp(`"${key}"`).test(r.text), `payload tiến độ KHÔNG có khoá "${key}"`)
    }
    const mine = r.json?.progress?.find((p) => p.examId === exam.examId)
    check(r.json?.progress?.length === 1, 'đề ẩn bị loại khỏi tiến độ (NEVER #8)', r.text)
    check(mine?.total === 2 && mine?.done === 1, 'đề test: done 1 / total 2 sau lượt nộp Part 1', JSON.stringify(mine))
    check(mine?.nextGroupId === p3Group, 'nextGroupId = đoạn chưa làm kế tiếp (Part 3)', String(mine?.nextGroupId))

    const o = await progressOf({ identityToken: otherToken, examIds: ids })
    const om = o.json?.progress?.find((p) => p.examId === exam.examId)
    check(om?.done === 0 && om?.total === 2, 'em khác không thấy lượt của em này: done 0', JSON.stringify(om))
    check(om?.nextGroupId === p1Group, 'em khác: nextGroupId = đoạn đầu (Part 1)', String(om?.nextGroupId))

    const spoof = await progressOf({ identityToken: otherToken, examIds: ids, studentId: studentIds[0] })
    const sm = spoof.json?.progress?.find((p) => p.examId === exam.examId)
    check(sm?.done === 0, 'studentId trong body bị bỏ qua (suy từ token)', JSON.stringify(sm))

    check((await progressOf({ identityToken: 'khong-phai-uuid', examIds: ids })).status === 403, 'exam-progress: token rác → 403')
    check((await progressOf({ examIds: ids })).status === 403, 'exam-progress: thiếu token → 403')
    check((await progressOf({ identityToken: token })).status === 400, 'thiếu examIds → 400')
    check((await progressOf({ identityToken: token, examIds: ['x'] })).status === 400, 'examIds không phải uuid → 400')
    check((await progressOf({ identityToken: token, examIds: 'x' })).status === 400, 'examIds không phải mảng → 400')
    const tooMany = Array.from({ length: 51 }, () => exam.examId)
    check((await progressOf({ identityToken: token, examIds: tooMany })).status === 400, '51 examIds → 400')
    check((await progressOf({ identityToken: token, examIds: [] })).json?.progress?.length === 0, 'examIds rỗng → mảng rỗng')
    check((await segments({ identityToken: token, action: 'bogus' })).status === 400, 'action lạ → 400')
  }

  console.log('\n══ 403 / 400 / method ══')
  {
    const junk = await segments({ identityToken: 'khong-phai-uuid' })
    check(junk.status === 403, 'token rác → 403', String(junk.status))
    check(junk.json?.error === 'invalid_identity', 'error = invalid_identity')
    check((await segments({})).status === 403, 'thiếu token → 403')

    check((await segments({ identityToken: token, part: 5 })).status === 400, 'part=5 → 400')
    check((await segments({ identityToken: token, part: 0 })).status === 400, 'part=0 → 400')
    check((await segments({ identityToken: token, page: 0 })).status === 400, 'page=0 → 400')
    check((await segments({ identityToken: token, page: 1001 })).status === 400, 'page=1001 → 400')
    check((await segments({ identityToken: token, unattemptedOnly: 'x' })).status === 400, "unattemptedOnly='x' → 400")

    const raw = await fetch(SEGMENTS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'khong json' })
    check(raw.status === 400, 'body không JSON → 400', String(raw.status))
    check((await fetch(SEGMENTS, { method: 'GET' })).status === 405, 'GET → 405')
    const opt = await fetch(SEGMENTS, { method: 'OPTIONS' })
    check(opt.status === 200 && opt.headers.get('access-control-allow-origin') !== null, 'OPTIONS → 200 + CORS')
  }

  console.log('\n══ KHÔNG ghi gì (chỉ đọc) ══')
  {
    const before = await attemptCount()
    await segments({ identityToken: token })
    await segments({ identityToken: token, part: 1, unattemptedOnly: true })
    check((await attemptCount()) === before, 'gọi dictation-segments không đổi số hàng dictation_attempts')
    check(before === countBefore + 1, 'chỉ lượt nộp có chủ đích thêm một hàng', `${countBefore} → ${before}`)
  }

  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await admin.from('dictation_attempts').delete().in('exam_id', [exam.examId, closedExam.examId])
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
}

process.exit(h.summary('dictation-segments đúng — chỉ đọc, không lộ transcript, đề ẩn bị loại'))
