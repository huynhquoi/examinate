import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam } from './lib/exam-fixtures.ts'
import { isPresignedUrlFor, openMediaStorage } from './lib/media-storage.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs, type AppRole } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want
const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/class-question-detail`
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const storage = openMediaStorage('local')
const cleanups: Array<() => PromiseLike<unknown>> = []

type Detail = {
  error?: string
  message?: string
  group?: { part: number; transcript: string | null; audio_path: string | null; image_path: string | null }
  questions?: { question_no: number; correct_answer: string; explanation: string | null }[]
  choices?: { answered: number; chose_a: number; chose_b: number }
  wrongStudents?: { full_name: string; wrong: number; answered: number; wrong_choices: string[] }[]
}

async function call(token: string | null, body: unknown) {
  const res = await fetch(FN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  const text = await res.text()
  let json: Detail = {}
  try {
    json = JSON.parse(text)
  } catch {
    // Non-JSON body: the status check below reports it.
  }
  return { status: res.status, json, text }
}

async function mkUser(role: AppRole, label: string) {
  const user = await createUserWithRole(admin, role, { label })
  cleanups.push(user.cleanup)
  return { id: user.id, token: (await signInAs(env, user)).token }
}

async function insertRow(table: string, row: Record<string, unknown>) {
  const { data, error } = await admin.from(table).insert(row).select('id').single()
  if (error || !data) throw new Error(`tạo ${table} thất bại: ${error?.message}`)
  cleanups.push(() => admin.from(table).delete().eq('id', data.id))
  return data.id as string
}

try {
  const owner = await mkUser('admin', 'admin-chu-de-cqd')
  const otherAdmin = await mkUser('admin', 'admin-khac-cqd')
  const teacherA = await mkUser('teacher', 'gv-a-cqd')
  const teacherB = await mkUser('teacher', 'gv-b-cqd')
  const studentUser = await mkUser('student', 'hs-cqd')

  const exam = await buildExam(admin, owner.id, '[CLASS-QUESTION-DETAIL] Đề', 2)
  cleanups.push(() => cleanupExam(admin, exam.examId))
  const q101 = exam.byNo.get(101) as string
  await admin.from('questions').update({ explanation: 'GIAI-THICH-101' }).eq('id', q101)

  const classA = await insertRow('classes', { name: 'verify-cqd-a', teacher_id: teacherA.id })
  const classB = await insertRow('classes', { name: 'verify-cqd-b', teacher_id: teacherB.id })
  const pupil = (full_name: string, class_id: string) => insertRow('students', { full_name, class_id, created_by: owner.id })
  const wrongPupil = await pupil('HS sai', classA)
  const rightPupil = await pupil('HS dung', classA)
  const draftPupil = await pupil('HS dang do', classA)
  await pupil('HS lop B', classB)

  const correct = exam.answerByNo.get(101) as string
  const wrongChoice = correct === 'A' ? 'B' : 'A'
  const attempt = async (studentId: string, submitted: boolean, selected: string, questionId = q101, part = 5) => {
    const id = await insertRow('practice_attempts', {
      exam_id: exam.examId, student_id: studentId, scope: 'part', parts: [part],
      ...(submitted ? { submitted_at: new Date().toISOString(), raw_correct: 0, raw_total: 2 } : {}),
    })
    const { error } = await admin
      .from('practice_answers')
      .insert({ attempt_id: id, question_id: questionId, selected, is_correct: selected === correct })
    if (error) throw new Error(`tạo đáp án thất bại: ${error.message}`)
  }
  await attempt(wrongPupil, true, wrongChoice)
  await attempt(rightPupil, true, correct)
  await attempt(draftPupil, false, wrongChoice)

  const base = { classId: classA, examId: exam.examId, questionNo: 101 }

  console.log('\n══ GV của lớp, câu lớp đã làm → đủ nội dung ══')
  {
    const r = await call(teacherA.token, base)
    want(r.status === 200, 'GV A → 200', `status ${r.status} ${r.json.error ?? ''}`)
    const q = r.json.questions?.find((x) => x.question_no === 101)
    want(q?.correct_answer === correct && q?.explanation === 'GIAI-THICH-101', 'có đáp án và giải thích câu 101')
    want(r.json.questions?.length === 2 && r.json.group?.part === 5, 'chỉ trả đúng nhóm chứa câu đó (2 câu Part 5)', `${r.json.questions?.length} câu`)
    want(r.json.choices?.answered === 2 && r.json.choices.chose_a === 1 && r.json.choices.chose_b === 1,
      'phân bố lựa chọn: 2 lượt đã nộp, không tính lượt đang dở', JSON.stringify(r.json.choices))
    const w = r.json.wrongStudents
    want(w?.length === 1 && w[0].full_name === 'HS sai' && w[0].wrong_choices.join() === wrongChoice,
      'danh sách làm sai: đúng một em, đúng lựa chọn', JSON.stringify(w))
    want(!r.text.includes('audio_url') && !r.text.includes('image_url'), 'payload không lộ object key của media')
    for (const mode of ['first', 'latest']) want((await call(teacherA.token, { ...base, mode })).status === 200, `chế độ ${mode} → 200`)
    want((await call(owner.token, base)).status === 200, 'admin chủ đề → 200')
  }

  console.log('\n══ Đề đã ẩn: vẫn xem được, vì đây là kết quả đã nộp ══')
  {
    await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
    want((await call(teacherA.token, base)).status === 200, 'GV A, đề ẩn → 200')
    await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)
  }

  console.log('\n══ Mọi lý do từ chối đều ra CÙNG một 403 ══')
  {
    const cases: [string, string, Record<string, unknown>][] = [
      ['GV B hỏi lớp của GV A', teacherB.token, base],
      ['GV B, lớp mình chưa làm đề này', teacherB.token, { ...base, classId: classB }],
      ['GV A, câu lớp chưa được giao (Part 2)', teacherA.token, { ...base, questionNo: 7 }],
      ['GV A, câu không có trong đề', teacherA.token, { ...base, questionNo: 200 }],
      ['GV A, đề không tồn tại', teacherA.token, { ...base, examId: crypto.randomUUID() }],
      ['GV A, ngoài khoảng thời gian', teacherA.token, { ...base, since: '2099-01-01T00:00:00Z' }],
      ['admin, lớp không tồn tại', owner.token, { ...base, classId: crypto.randomUUID() }],
      ['admin không tạo đề này', otherAdmin.token, base],
    ]
    const messages = new Set<string>()
    for (const [label, token, body] of cases) {
      const r = await call(token, body)
      messages.add(r.text)
      want(r.status === 403 && r.json.error === 'forbidden', `${label} → 403`, `status ${r.status} ${r.json.error ?? ''}`)
    }
    want(messages.size === 1, 'body của mọi 403 giống hệt nhau', `${messages.size} kiểu`)
    // Same attempt, but the student has left the class: the teacher loses the question at once.
    await admin.from('students').update({ class_id: classB }).in('id', [wrongPupil, rightPupil])
    want((await call(teacherA.token, base)).status === 403, 'HS chuyển lớp: GV cũ → 403')
    want((await call(teacherB.token, { ...base, classId: classB })).status === 200, 'HS chuyển lớp: GV mới → 200')
    await admin.from('students').update({ class_id: classA }).in('id', [wrongPupil, rightPupil])
  }

  console.log('\n══ Câu Nghe: transcript và media đã ký ══')
  {
    const q7 = exam.byNo.get(7) as string
    const audio = `${exam.examId}/q7.mp3`
    const image = `${exam.examId}/q7.jpg`
    cleanups.push(() => storage.deleteObjects([audio, image]))
    await storage.putObject(audio, new Uint8Array([0xff, 0xfb, 0x90, 0x00]), 'audio/mpeg')
    await storage.putObject(image, new Uint8Array([0xff, 0xd8, 0xff, 0x00]), 'image/jpeg')
    const { data: q } = await admin.from('questions').select('group_id').eq('id', q7).single()
    const { error } = await admin
      .from('question_groups')
      .update({ audio_url: audio, audio_duration_seconds: 1, image_url: image, transcript: 'TRANSCRIPT-7' })
      .eq('id', q?.group_id)
    if (error) throw new Error(`gắn media thất bại: ${error.message}`)
    want((await call(teacherA.token, { ...base, questionNo: 7 })).status === 403, 'có media nhưng lớp chưa làm → vẫn 403')
    await attempt(wrongPupil, true, 'A', q7, 2)
    const r = await call(teacherA.token, { ...base, questionNo: 7 })
    const g = r.json.group
    want(r.status === 200 && g?.part === 2 && g.transcript === 'TRANSCRIPT-7', 'có transcript của nhóm', `status ${r.status}`)
    want(isPresignedUrlFor(g?.audio_path, audio) && isPresignedUrlFor(g?.image_path, image), 'audio và ảnh là URL đã ký')
    want((await fetch(g?.audio_path as string)).status === 200, 'mở được audio bằng URL đã ký')
  }

  console.log('\n══ Học viên, chưa đăng nhập, body sai ══')
  {
    const student = await call(studentUser.token, base)
    want(student.status === 403 && !student.text.includes('GIAI-THICH'), 'học viên → 403', `status ${student.status}`)
    want((await call(studentUser.token, 'khong-phai-json')).status === 403, 'role kiểm TRƯỚC khi đọc body')
    want((await call(null, base)).status === 401, 'không có phiên → 401')
    const bad: [string, unknown][] = [
      ['body không phải JSON', 'khong-phai-json'],
      ['thiếu lớp', { ...base, classId: null }],
      ['lớp không phải UUID', { ...base, classId: 'x' }],
      ['số câu là chữ', { ...base, questionNo: '101' }],
      ['mốc thời gian sai', { ...base, since: 'hom qua' }],
      ['chế độ lạ', { ...base, mode: 'best' }],
    ]
    for (const [label, body] of bad) {
      const r = await call(owner.token, body)
      want(r.status === 400, `${label} → 400`, `status ${r.status}`)
    }
  }
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup()
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('class-question-detail đúng (quyền theo lớp, chỉ câu lớp đã làm, 403 gộp)'))
