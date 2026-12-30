import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { makeStudentAccounts } from './lib/account-fixtures.ts'
import { buildExam, cleanupExam, postFunction, type BuiltExam } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const cleanups: Array<() => PromiseLike<unknown>> = []

const PERMISSION_DENIED = '42501'
const HOUR = 3_600_000
const SHORT_DEADLINE_MS = 4_000
const PREFIX = `[ASSIGN ${crypto.randomUUID().slice(0, 8)}]`

type HomeAssignment = { id: string; kind: string; targetId: string; targetName: string; parts: number[] | null; status: string }
type ListRow = { id: string; student_count: number; done_count: number; late_count: number; total: number }
type ProgressRow = { student_id: string; status: string; completed_at: string | null }

const inFuture = (ms: number) => new Date(Date.now() + ms).toISOString()

async function post<T>(name: string, body: unknown, token: string) {
  const r = await postFunction(`${env.apiUrl}/functions/v1/${name}`, body, token)
  return { status: r.status, json: r.json as T | null }
}

async function homeAssignments(token: string): Promise<HomeAssignment[] | null> {
  const r = await post<{ assignments?: HomeAssignment[] | null }>('student-home', {}, token)
  if (r.status !== 200) throw new Error(`student-home trả ${r.status}`)
  return r.json?.assignments ?? null
}

async function assign(client: SupabaseClient, classId: string, args: Record<string, unknown>): Promise<string> {
  const { data, error } = await client.rpc('assignment_create', {
    p_class_id: classId, p_kind: 'exam', p_parts: null, p_new_words: null, p_due_at: inFuture(HOUR), ...args,
  })
  if (error) throw new Error(`giao bài thất bại: ${error.message}`)
  return data as string
}

async function submitPart5(exam: BuiltExam, token: string) {
  const start = await post<{ practiceAttemptId?: string }>('practice-start', { examId: exam.examId, scope: 'part', parts: [5] }, token)
  const answers = Object.fromEntries([...exam.byNo].map(([no, id]) => [id, exam.answerByNo.get(no)!]))
  return post('practice-submit', { practiceAttemptId: start.json?.practiceAttemptId, answers }, token)
}

async function progressOf(client: SupabaseClient, assignmentId: string): Promise<Map<string, ProgressRow>> {
  const { data, error } = await client.rpc('assignment_progress', { p_assignment_id: assignmentId })
  if (error) throw new Error(`assignment_progress: ${error.message}`)
  return new Map((data as ProgressRow[]).map((row) => [row.student_id, row]))
}

try {
  const newTeacher = async (label: string) => {
    const user = await createUserWithRole(admin, 'teacher', { label })
    cleanups.push(user.cleanup)
    return { id: user.id, client: (await signInAs(env, user)).client }
  }
  const teacherA = await newTeacher('assign-gv-a')
  const teacherB = await newTeacher('assign-gv-b')

  const exam = await buildExam(admin, teacherA.id, `${PREFIX} Đề`, 3)
  cleanups.push(() => cleanupExam(admin, exam.examId))
  const { data: klass, error: classError } = await admin
    .from('classes').insert({ name: `${PREFIX} Lớp`, teacher_id: teacherA.id }).select('id').single()
  if (classError || !klass) throw new Error(`tạo lớp thất bại: ${classError?.message}`)
  cleanups.push(() => admin.from('classes').delete().eq('id', klass.id))
  const accounts = makeStudentAccounts(admin, env, teacherA.id)
  cleanups.push(() => accounts.cleanup())
  const early = await accounts.mk('Hoc Vien Dung Han')
  const tardy = await accounts.mk('Hoc Vien Tre')
  const idle = await accounts.mk('Hoc Vien Chua Lam')
  const outsider = await accounts.mk('Hoc Vien Ngoai Lop')
  const { error: joinError } = await admin.from('students').update({ class_id: klass.id }).in('id', [early.id, tardy.id, idle.id])
  if (joinError) throw new Error(`xếp lớp thất bại: ${joinError.message}`)

  console.log('\n══ giao bài → trang chủ học viên ══')
  await submitPart5(exam, idle.token)
  const id = await assign(teacherA.client, klass.id, { p_target_id: exam.examId, p_parts: [5], p_due_at: inFuture(SHORT_DEADLINE_MS) })
  const dueReached = new Promise((resolve) => setTimeout(resolve, SHORT_DEADLINE_MS + 500))
  const seen = await homeAssignments(early.token)
  want(seen?.length === 1 && seen[0].id === id && seen[0].status === 'pending', 'học viên của lớp thấy bài, chưa làm')
  want(seen?.[0]?.targetId === exam.examId && seen[0].parts?.join() === '5', 'có đủ thông tin để mở đúng đề và Part')
  want((await homeAssignments(outsider.token))?.length === 0, 'học viên ngoài lớp không thấy bài')
  want((await submitPart5(exam, early.token)).status === 200, 'nộp Thi thử trước hạn')
  want((await homeAssignments(early.token))?.[0]?.status === 'done', 'nộp xong → done')

  await dueReached
  want((await submitPart5(exam, tardy.token)).status === 200, 'nộp Thi thử sau hạn vẫn được')
  want((await homeAssignments(tardy.token))?.[0]?.status === 'late', 'nộp sau hạn → late')

  console.log('\n══ giáo viên của lớp xem tiến độ ══')
  const progress = await progressOf(teacherA.client, id)
  want(progress.size === 3, 'đủ ba học viên của lớp', String(progress.size))
  want(progress.get(early.id)?.status === 'done', 'em nộp trước hạn: done')
  want(progress.get(tardy.id)?.status === 'late', 'em nộp sau hạn: late')
  want(progress.get(idle.id)?.status === 'overdue' && progress.get(idle.id)?.completed_at === null,
    'lượt nộp TRƯỚC khi giao không tính: vẫn chưa làm', progress.get(idle.id)?.status)
  const list = await teacherA.client.rpc('assignment_list', { p_class_id: klass.id, p_state: 'closed', p_limit: 20, p_offset: 0 })
  const row = (list.data as ListRow[] | null)?.[0]
  want(row?.id === id && row.student_count === 3 && row.done_count === 1 && row.late_count === 1, 'danh sách: 3 em, 1 đúng hạn, 1 trễ', JSON.stringify(row))

  console.log('\n══ gia hạn, ẩn đề ══')
  const { error: dueError } = await teacherA.client.rpc('assignment_set_due', { p_assignment_id: id, p_due_at: inFuture(HOUR) })
  want(!dueError, 'gia hạn được', dueError?.message)
  want((await homeAssignments(tardy.token))?.[0]?.status === 'done', 'gia hạn xong thì lượt trễ thành đúng hạn')
  await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
  want((await progressOf(teacherA.client, id)).get(idle.id)?.status === 'hidden', 'đề bị ẩn: em chưa làm hiện "hidden", không phải nợ bài')
  await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)

  console.log('\n══ giáo viên khác lớp và học viên: 42501 ở mọi RPC ══')
  const student = (await signInAs(env, early)).client
  for (const [label, client] of [['giáo viên B', teacherB.client], ['học viên', student]] as const) {
    const calls: [string, Record<string, unknown>][] = [
      ['assignment_create', { p_class_id: klass.id, p_kind: 'exam', p_target_id: exam.examId, p_parts: null, p_new_words: null, p_due_at: inFuture(HOUR) }],
      ['assignment_create_many', { p_class_ids: [klass.id], p_kind: 'exam', p_target_id: exam.examId, p_parts: null, p_new_words: null, p_due_at: inFuture(HOUR) }],
      ['assignment_detail', { p_assignment_id: id }],
      ['assignment_set_due', { p_assignment_id: id, p_due_at: inFuture(HOUR) }],
      ['assignment_delete', { p_assignment_id: id }],
      ['assignment_progress', { p_assignment_id: id }],
      ['assignment_list', { p_class_id: klass.id, p_state: null, p_limit: 20, p_offset: 0 }],
      ['assignment_list', { p_class_id: null, p_state: null, p_limit: 20, p_offset: 0 }],
      ['student_assignments', { p_student_id: early.id }],
    ]
    for (const [name, args] of calls) {
      const { error } = await client.rpc(name, args)
      want(error?.code === PERMISSION_DENIED, `${label} gọi ${name}(${args.p_class_id === null ? 'mọi lớp' : ''}) → 42501`, error?.code)
    }
  }
  const missing = await teacherA.client.rpc('assignment_progress', { p_assignment_id: crypto.randomUUID() })
  want(missing.error?.code === PERMISSION_DENIED, 'mã bài giao không có → cùng 42501, không lộ là có hay không', missing.error?.code)

  console.log('\n══ giao một bài cho nhiều lớp ══')
  const { data: others, error: othersError } = await admin.from('classes')
    .insert([{ name: `${PREFIX} Lớp 2`, teacher_id: teacherA.id }, { name: `${PREFIX} Lớp B`, teacher_id: teacherB.id }]).select('id, teacher_id')
  if (othersError || !others) throw new Error(`tạo lớp thất bại: ${othersError?.message}`)
  cleanups.push(() => admin.from('classes').delete().in('id', others.map((c) => c.id)))
  const second = others.find((c) => c.teacher_id === teacherA.id)!.id
  const foreign = others.find((c) => c.teacher_id === teacherB.id)!.id
  const assignMany = (classIds: string[]) => teacherA.client.rpc('assignment_create_many', {
    p_class_ids: classIds, p_kind: 'exam', p_target_id: exam.examId, p_parts: null, p_new_words: null, p_due_at: inFuture(HOUR),
  })
  const countSecond = async () => (await admin.from('assignments').select('id', { count: 'exact', head: true }).eq('class_id', second)).count
  const mixed = await assignMany([second, foreign])
  want(mixed.error?.code === PERMISSION_DENIED, 'lẫn một lớp của người khác → 42501', mixed.error?.code)
  want((await countSecond()) === 0, 'lớp của mình cũng không nhận bài: hỏng một là hỏng cả')
  const both = await assignMany([second])
  want(both.data === 1 && (await countSecond()) === 1, 'lớp của mình thì giao được', both.error?.message)

  console.log('\n══ xoá bài giao ══')
  const { error: deleteError } = await teacherA.client.rpc('assignment_delete', { p_assignment_id: id })
  want(!deleteError, 'giáo viên của lớp xoá được', deleteError?.message)
  want((await homeAssignments(early.token))?.length === 0, 'học viên không còn thấy bài')
  const { count } = await admin.from('practice_attempts').select('id', { count: 'exact', head: true })
    .eq('exam_id', exam.examId).not('submitted_at', 'is', null)
  want(count === 3, 'lượt đã nộp của học viên còn nguyên', String(count))
} finally {
  for (const undo of cleanups.reverse()) {
    const result = (await undo()) as { error?: { message: string } | null } | undefined
    if (result?.error) console.warn(`  ⚠ dọn thất bại: ${result.error.message}`)
  }
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
process.exit(h.summary('giao bài đúng (RPC + student-home)'))
