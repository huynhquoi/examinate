import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs, type AppRole } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const FUNCTIONS = [
  'import-exam?action=upload',
  'edit-exam?action=read',
  'delete-exam',
  'score-conversion?action=read',
  'score-conversion?action=save',
  'teacher-attempt-detail',
  'class-question-detail',
  'manage-users',
  'vocab-books?action=list',
] as const
// A teacher gets through the role gate here; class ownership is checked in classes.sql and verify-manage-users.
const TEACHER_FUNCTIONS: readonly string[] = ['teacher-attempt-detail', 'class-question-detail', 'manage-users']
const ADMIN_ACTIONS = ['create-teacher', 'set-role', 'set-disabled', 'set-user-password', 'delete-orphan', 'reassign-class']
const PERMISSION_DENIED = '42501'
const PEOPLE_ARGS = {
  p_query: null, p_role: null, p_class_id: null, p_no_class: false, p_sort: 'name', p_limit: 50, p_offset: 0,
}
const PEOPLE_LIST_ARGS = { ...PEOPLE_ARGS, p_status: null }
const STATS_CALLS: [string, Record<string, unknown>][] = [
  ['class_list_stats', {}],
  ['practice_stats_overview', { p_class_id: null }],
  ['practice_wrong_rate', { p_class_id: null }],
  ['practice_question_choices', { p_exam_id: null, p_question_no: 1, p_class_id: null }],
  ['assignment_options', {}],
  ['class_sessions_calendar', { p_from: '2028-01-01', p_to: '2028-01-31' }],
  ['assignment_list', { p_class_id: null, p_state: null, p_limit: 20, p_offset: 0 }],
  ['tuition_overview', { p_teacher_id: null }],
  ['tuition_monthly', { p_from: '2026-01-01', p_to: '2026-12-01', p_teacher_id: null }],
]
const STUDENT_CALLS: [string, Record<string, unknown>][] = [
  ['student_profile_header', {}],
  ['student_overview', {}],
  ['student_question_labels', {}],
  ['student_assignment_list', {}],
  ['student_vocab_overview', {}],
  ['student_activity_calendar', {}],
  ['student_notes_list', {}],
  ['student_goal_set', { p_target: 700 }],
  ['student_entry_score_set', { p_total: 500, p_listening: null, p_reading: null }],
  ['learning_report_list', {}],
  ['learning_report_create', { p_from: '2026-11-02', p_to: '2026-11-15' }],
]
const CLASS_CALLS: [string, Record<string, unknown>][] = [
  ['class_progress', {}],
  ['class_overview', {}],
  ['class_set_ended', { p_ended: true }],
  ['class_set_dates', { p_starts_on: '2027-01-05', p_ends_on: '2027-03-30' }],
  ['class_score_trend', {}],
  ['class_part_matrix', {}],
  ['class_student_part', { p_student_id: crypto.randomUUID(), p_part: 5 }],
  ['class_question_wrong_students', { p_exam_id: null, p_question_no: 1 }],
  ['class_tuition_fee_set', { p_fee: 1000 }],
  ['class_tuition', {}],
  ['class_tuition_entries', { p_student_id: null }],
]
const SLOTS = [{ weekday: 2, starts_at: '19:00', duration_minutes: 90 }]
const PLAN = { p_starts_on: '2028-01-04', p_planned: 4, p_slots: SLOTS }
// Called in this order by the admin; ends with a schedule in place so strangers have a real session to aim at.
const SCHEDULE_CALLS: [string, Record<string, unknown>][] = [
  ['class_schedule_preview', PLAN],
  ['class_schedule_set', PLAN],
  ['class_schedule', {}],
  ['class_session_add', { p_date: '2028-01-06', p_time: '19:00', p_duration: 90, p_note: null }],
  ['class_schedule_clear', {}],
  ['class_schedule_set', PLAN],
]
const sessionCalls = (id: string): [string, Record<string, unknown>][] => [
  ['class_session_move', { p_session_id: id, p_date: '2028-01-05', p_time: '19:00', p_duration: 90, p_reason: 'holiday', p_note: null }],
  ['class_session_cancel', { p_session_id: id, p_reason: 'holiday', p_note: null }],
]
// The shared session is in the future: its roster can be read, but nothing can be marked yet.
const attendanceCalls = (id: string): [string, Record<string, unknown>, string | undefined][] => [
  ['class_attendance', { p_session_id: id }, undefined],
  ['class_attendance_save', { p_session_id: id, p_entries: [{ student_id: id, is_present: true }], p_expected_marked_at: null }, 'session_not_markable'],
  ['class_attendance_clear', { p_session_id: id, p_expected_marked_at: null }, 'session_not_markable'],
]
// The admin is refused on the data, not on the gate, so the shared class stays free of entries and can be deleted.
const TUITION_CALLS: [string, Record<string, unknown>, string][] = [
  ['tuition_override_set', { p_student_id: crypto.randomUUID(), p_amount: 1, p_reason: 'x' }, 'student_not_in_class'],
  [
    'tuition_entry_add',
    {
      p_request_id: crypto.randomUUID(), p_student_id: crypto.randomUUID(), p_kind: 'payment', p_amount: 0,
      p_paid_on: '2026-12-01', p_method: 'cash', p_note: null,
    },
    'amount_invalid',
  ],
]
// Called in this order by the admin; finalising needs the draft, so deleting uses a second one.
const reportCalls = (reportId: string, updatedAt: string): [string, Record<string, unknown>][] => [
  ['learning_report_get', { p_report_id: reportId }],
  [
    'learning_report_save',
    {
      p_report_id: reportId, p_from: '2026-11-02', p_to: '2026-11-20',
      p_final_attempt_id: null, p_comments: { general: 'ok' }, p_updated_at: updatedAt,
    },
  ],
  ['learning_report_finalize', { p_report_id: reportId, p_updated_at: updatedAt }],
  ['learning_report_delete_draft', { p_report_id: reportId }],
]
// Open to every signed-in account: each call only ever sees the caller's own rows.
const NOTIFICATION_CALLS = ['notification_list', 'notification_unread_count', 'notification_mark_read']
const TEACHER_CALLS = ['class_list_stats', 'assignment_options', 'class_sessions_calendar', 'tuition_overview', 'tuition_monthly']

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const h = makeHarness()
const want = h.want
const cleanups: Array<() => PromiseLike<unknown>> = []

async function callFn(fn: string, token: string, payload: Record<string, unknown> = {}) {
  const res = await fetch(`${env.apiUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  })
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return { status: res.status, error: body?.error }
}

const tagName = (label: string) => `[ROLE] ${label} ${crypto.randomUUID().slice(0, 8)}`

async function insertExam(client: SupabaseClient, userId: string) {
  return client.from('exams').insert({ title: '[ROLE-MATRIX] đề', created_by: userId }).select('id')
}

type Caller = { name: string; role: AppRole | null; isDisabled?: boolean }
const DENIED_CALLERS: Caller[] = [
  { name: 'teacher', role: 'teacher' },
  { name: 'student', role: 'student' },
  { name: 'không có profile', role: null },
  { name: 'admin bị vô hiệu', role: 'admin', isDisabled: true },
]

let sharedClassId = ''
let sharedSessionId = ''
let sharedDraft = { id: '', updated_at: '' }
try {
  const { data: tag, error: tagError } = await admin.from('tags').insert({ name: tagName('fixture') }).select('id').single()
  if (tagError || !tag) throw new Error(`tạo tag thất bại: ${tagError?.message}`)
  cleanups.push(() => admin.from('tags').delete().eq('id', tag.id))

  const { data: spareTag, error: spareError } = await admin.from('tags').insert({ name: tagName('spare') }).select('id').single()
  if (spareError || !spareTag) throw new Error(`tạo tag thất bại: ${spareError?.message}`)
  cleanups.push(() => admin.from('tags').delete().eq('id', spareTag.id))

  console.log('\n══ admin: làm được mọi việc ══')
  {
    const user = await createUserWithRole(admin, 'admin')
    cleanups.push(user.cleanup)
    cleanups.push(() => admin.from('students').delete().eq('created_by', user.id))
    cleanups.push(() => admin.from('exams').delete().eq('created_by', user.id))
    const { client, token } = await signInAs(env, user)

    const exam = await insertExam(client, user.id)
    want(exam.data?.length === 1, 'admin INSERT exams', exam.error?.message)
    const student = await client.from('students').insert({ full_name: 'HS role', created_by: user.id })
    want(student.error?.code === PERMISSION_DENIED, 'admin cũng KHÔNG INSERT thẳng được students', student.error?.code ?? 'GHI ĐƯỢC!')
    const name = tagName('admin')
    cleanups.push(() => admin.from('tags').delete().eq('name', name))
    const newTag = await client.from('tags').insert({ name })
    want(!newTag.error, 'admin INSERT tags', newTag.error?.message)
    const link = await client.from('exam_tags').insert({ exam_id: exam.data?.[0]?.id, tag_id: tag.id })
    want(!link.error, 'admin INSERT exam_tags', link.error?.message)

    const self = await client.from('profiles').update({ role: 'student' }).eq('user_id', user.id)
    want(self.error?.code === PERMISSION_DENIED, 'admin cũng KHÔNG UPDATE được profiles qua PostgREST', self.error?.code ?? 'SỬA ĐƯỢC!')

    const people = await client.rpc('admin_people_page', PEOPLE_ARGS)
    want((people.data?.length ?? 0) > 0, 'admin đọc được admin_people_page', people.error?.message)
    const list = await client.rpc('admin_people_list', PEOPLE_LIST_ARGS)
    want((list.data?.length ?? 0) > 0, 'admin đọc được admin_people_list', list.error?.message)
    const counts = await client.rpc('admin_people_counts')
    want(counts.data?.length === 1, 'admin đọc được admin_people_counts', counts.error?.message)
    const { data: review, error: reviewError } = await client.rpc('admin_exam_review_status')
    want(!reviewError && review?.length === 0, 'admin_exam_review_status → 0 hàng', reviewError?.message ?? `${review?.length} hàng`)
    const overview = await client.rpc('admin_overview')
    want(typeof overview.data?.counts?.exams === 'number', 'admin đọc được admin_overview', overview.error?.message)
    const activity = await client.rpc('admin_learning_activity', { p_days: 7 })
    want(activity.data?.days?.length === 7, 'admin đọc được admin_learning_activity', activity.error?.message)
    for (const [fn, args] of STATS_CALLS) {
      const r = await client.rpc(fn, args)
      want(!r.error, `admin gọi được ${fn} cho mọi lớp`, r.error?.message)
    }
    // Owned by the admin, so every caller below is a stranger to it.
    const shared = await admin.from('classes').insert({ name: tagName('class'), teacher_id: user.id }).select('id').single()
    if (shared.error) throw new Error(`tạo lớp mồi thất bại: ${shared.error.message}`)
    sharedClassId = shared.data.id
    cleanups.push(() => admin.from('classes').delete().eq('id', sharedClassId))
    const pupil = await admin
      .from('students').insert({ full_name: 'HS role', created_by: user.id, class_id: sharedClassId }).select('id').single()
    if (pupil.error) throw new Error(`tạo HS mồi thất bại: ${pupil.error.message}`)
    cleanups.push(() => admin.from('students').delete().eq('id', pupil.data.id))
    // A second foreign-key path between classes and students makes this embed ambiguous and breaks every class list.
    const roster = await client.from('classes').select('students(count)').eq('id', sharedClassId).single()
    want(roster.data?.students[0]?.count === 1, 'đọc được sĩ số qua students(count)', roster.error?.message)
    for (const [fn, args] of CLASS_CALLS) {
      const own = 'p_student_id' in args ? { p_student_id: pupil.data.id } : {}
      const r = await client.rpc(fn, { p_class_id: sharedClassId, ...args, ...own })
      want(!r.error, `admin gọi được ${fn}`, r.error?.message)
    }
    const reopened = await client.rpc('class_set_ended', { p_class_id: sharedClassId, p_ended: false })
    if (reopened.error) throw new Error(`mở lại lớp mồi thất bại: ${reopened.error.message}`)
    for (const [fn, args] of SCHEDULE_CALLS) {
      const r = await client.rpc(fn, { p_class_id: sharedClassId, ...args })
      want(!r.error, `admin gọi được ${fn}`, r.error?.message)
    }
    const schedule = await client.rpc('class_schedule', { p_class_id: sharedClassId })
    sharedSessionId = schedule.data?.sessions?.[0]?.id
    if (!sharedSessionId) throw new Error(`không có buổi mồi: ${schedule.error?.message ?? 'lịch rỗng'}`)
    for (const [fn, args] of sessionCalls(sharedSessionId)) {
      const r = await client.rpc(fn, args)
      want(!r.error, `admin gọi được ${fn}`, r.error?.message)
    }
    for (const [fn, args, refusal] of attendanceCalls(sharedSessionId)) {
      const r = await client.rpc(fn, args)
      want(r.error?.message === refusal, `admin qua được cổng của ${fn}`, r.error?.message ?? 'không lỗi')
    }
    for (const [fn, args, refusal] of TUITION_CALLS) {
      const r = await client.rpc(fn, { p_class_id: sharedClassId, ...args })
      want(r.error?.message === refusal, `admin qua được cổng của ${fn}`, r.error?.message ?? 'không lỗi')
    }
    const due = await client.rpc('attendance_due')
    want(due.error?.code === PERMISSION_DENIED, 'attendance_due: admin → 42501', due.error?.code ?? 'GỌI ĐƯỢC!')

    for (const [fn, args] of STUDENT_CALLS) {
      const r = await client.rpc(fn, { p_student_id: pupil.data.id, ...args })
      want(!r.error && (r.data !== null || fn === 'student_goal_set' || fn === 'student_entry_score_set'), `admin gọi được ${fn}`, r.error?.message)
    }

    const readDraft = async () => {
      const list = await client.rpc('learning_report_list', { p_student_id: pupil.data.id })
      const id = list.data?.find((r: { status: string }) => r.status === 'draft')?.id as string
      const { data, error } = await client.rpc('learning_report_get', { p_report_id: id })
      if (error) throw new Error(`đọc nháp báo cáo thất bại: ${error.message}`)
      return { id, updated_at: data.updated_at as string }
    }
    const calls = reportCalls('', '').map(([fn]) => fn)
    for (const fn of calls) {
      if (fn === 'learning_report_delete_draft') {
        const next = await client.rpc('learning_report_create', { p_student_id: pupil.data.id, p_from: '2026-11-02', p_to: '2026-11-15' })
        if (next.error) throw new Error(`tạo nháp thứ hai thất bại: ${next.error.message}`)
      }
      const draft = await readDraft()
      const args = reportCalls(draft.id, draft.updated_at).find(([name]) => name === fn)![1]
      const r = await client.rpc(fn, args)
      want(!r.error, `admin gọi được ${fn}`, r.error?.message)
    }
    const bait = await client.rpc('learning_report_create', { p_student_id: pupil.data.id, p_from: '2026-11-02', p_to: '2026-11-15' })
    if (bait.error) throw new Error(`tạo nháp mồi thất bại: ${bait.error.message}`)
    sharedDraft = await readDraft()

    for (const fn of FUNCTIONS) {
      const r = await callFn(fn, token)
      // teacher-attempt-detail and edit-exam reject the empty body with 400, which proves the role gate was passed.
      want(r.status === 200 || r.status === 400, `admin → ${fn} qua được cổng role`, `status ${r.status}`)
    }
  }

  for (const caller of DENIED_CALLERS) {
    console.log(`\n══ ${caller.name}: PHẢI bị từ chối ══`)
    const user = await createUserWithRole(admin, caller.role, { isDisabled: caller.isDisabled })
    cleanups.push(user.cleanup)
    cleanups.push(() => admin.from('students').delete().eq('created_by', user.id))
    cleanups.push(() => admin.from('exams').delete().eq('created_by', user.id))
    const { client, token } = await signInAs(env, user)

    const { data: ownExam, error: ownExamError } = await insertExam(admin, user.id)
    if (ownExamError || !ownExam?.[0]) throw new Error(`tạo đề mồi thất bại: ${ownExamError?.message}`)
    const examId = ownExam[0].id as string
    // Bait rows owned by the caller: without them 0 rows would pass even with no role check.
    const { data: ownStudent, error: ownStudentError } = await admin
      .from('students').insert({ full_name: 'HS mồi', created_by: user.id }).select('id').single()
    if (ownStudentError || !ownStudent) throw new Error(`tạo HS mồi thất bại: ${ownStudentError?.message}`)
    const { error: ownLinkError } = await admin.from('exam_tags').insert({ exam_id: examId, tag_id: tag.id })
    if (ownLinkError) throw new Error(`gán tag mồi thất bại: ${ownLinkError.message}`)

    const writes = {
      'INSERT exams': () => insertExam(client, user.id),
      'INSERT students': () => client.from('students').insert({ full_name: 'HS role', created_by: user.id }),
      'INSERT tags': () => client.from('tags').insert({ name: tagName('denied') }),
      'INSERT exam_tags vào đề mang tên mình': () =>
        client.from('exam_tags').insert({ exam_id: examId, tag_id: spareTag.id }),
      'INSERT profiles': () => client.from('profiles').insert({ user_id: user.id, role: 'admin' }),
      'UPDATE profiles.role của mình': () => client.from('profiles').update({ role: 'admin' }).eq('user_id', user.id),
      'DELETE profiles của mình': () => client.from('profiles').delete().eq('user_id', user.id),
    }
    for (const [label, run] of Object.entries(writes)) {
      const { error } = await run()
      want(error?.code === PERMISSION_DENIED, label, error?.code ?? 'GHI ĐƯỢC!')
    }

    await client.from('exams').update({ title: 'BỊ SỬA' }).eq('id', examId)
    await client.from('students').update({ full_name: 'BỊ SỬA' }).eq('id', ownStudent.id)
    await client.from('exam_tags').delete().eq('exam_id', examId)
    const { data: links } = await admin.from('exam_tags').select('tag_id').eq('exam_id', examId)
    want(links?.length === 1, 'DELETE exam_tags không có tác dụng', `${links?.length} hàng`)
    await client.from('students').delete().eq('id', ownStudent.id)
    await client.from('exams').delete().eq('id', examId)
    const { data: examAfter } = await admin.from('exams').select('title').eq('id', examId).maybeSingle()
    want(examAfter?.title === '[ROLE-MATRIX] đề', 'UPDATE/DELETE exams không có tác dụng', examAfter?.title ?? 'ĐÃ BỊ XOÁ')
    const { data: studentAfter } = await admin.from('students').select('full_name').eq('id', ownStudent.id).maybeSingle()
    want(studentAfter?.full_name === 'HS mồi', 'UPDATE/DELETE students không có tác dụng', studentAfter?.full_name ?? 'ĐÃ BỊ XOÁ')

    for (const table of ['exams', 'students', 'tags', 'exam_tags'] as const) {
      const { data, error } = await client.from(table).select('*').limit(5)
      want(!error && data?.length === 0, `SELECT ${table} → 0 hàng`, error?.message ?? `${data?.length} hàng`)
    }

    const { data: profiles } = await client.from('profiles').select('user_id')
    const others = (profiles ?? []).filter((p) => p.user_id !== user.id).length
    want(others === 0, 'không thấy profile của người khác', `${others} hàng`)

    // user_metadata is user-writable, so a forged role there must change nothing.
    const { error: metaError } = await client.auth.updateUser({ data: { role: 'admin' } })
    if (metaError) throw new Error(`updateUser thất bại: ${metaError.message}`)

    for (const fn of FUNCTIONS) {
      const r = await callFn(fn, token)
      if (caller.role === 'teacher' && TEACHER_FUNCTIONS.includes(fn)) {
        want(r.status === 400, `${fn} qua cổng role, body rỗng → 400`, `status ${r.status}`)
        continue
      }
      want(r.status === 403 && r.error === 'forbidden', `${fn} → 403`, `status ${r.status} ${r.error ?? ''}`)
    }
    for (const action of ADMIN_ACTIONS) {
      const r = await callFn('manage-users', token, { action, userId: user.id, role: 'teacher', disabled: false })
      want(r.status === 403 && r.error === 'forbidden', `manage-users ${action} → 403`, `status ${r.status} ${r.error ?? ''}`)
    }
    const { data: users } = await client.rpc('admin_list_users', { p_query: null, p_role: null, p_limit: 50, p_offset: 0 })
    want(users?.length === 0, 'admin_list_users → 0 hàng', `${users?.length} hàng`)
    const { data: people, error: peopleError } = await client.rpc('admin_people_page', PEOPLE_ARGS)
    want(!peopleError && people?.length === 0, 'admin_people_page → 0 hàng', peopleError?.message ?? `${people?.length} hàng`)
    const list = await client.rpc('admin_people_list', PEOPLE_LIST_ARGS)
    want(!list.error && list.data?.length === 0, 'admin_people_list → 0 hàng', list.error?.message ?? `${list.data?.length} hàng`)
    const counts = await client.rpc('admin_people_counts')
    want(!counts.error && counts.data?.length === 0, 'admin_people_counts → 0 hàng', counts.error?.message ?? `${counts.data?.length} hàng`)
    const { data: review, error: reviewError } = await client.rpc('admin_exam_review_status')
    want(!reviewError && review?.length === 0, 'admin_exam_review_status → 0 hàng', reviewError?.message ?? `${review?.length} hàng`)
    const overview = await client.rpc('admin_overview')
    want(overview.error?.code === PERMISSION_DENIED, 'admin_overview → bị từ chối', overview.error?.code ?? 'ĐỌC ĐƯỢC!')
    const activity = await client.rpc('admin_learning_activity', { p_days: 7 })
    want(activity.error?.code === PERMISSION_DENIED, 'admin_learning_activity → bị từ chối', activity.error?.code ?? 'ĐỌC ĐƯỢC!')
    for (const [fn, args] of STATS_CALLS) {
      if (TEACHER_CALLS.includes(fn) && caller.role === 'teacher') continue
      const r = await client.rpc(fn, args)
      want(r.error?.code === PERMISSION_DENIED, `${fn} mọi lớp → bị từ chối`, r.error?.code ?? 'ĐỌC ĐƯỢC!')
    }
    for (const [fn, args] of [...CLASS_CALLS, ...SCHEDULE_CALLS, ...TUITION_CALLS]) {
      const r = await client.rpc(fn, { p_class_id: sharedClassId, ...args })
      want(r.error?.code === PERMISSION_DENIED, `${fn} lớp người khác → 42501`, r.error?.code ?? 'GỌI ĐƯỢC!')
    }
    for (const [fn, args] of sessionCalls(sharedSessionId)) {
      const r = await client.rpc(fn, args)
      want(r.error?.code === PERMISSION_DENIED, `${fn} buổi của lớp người khác → 42501`, r.error?.code ?? 'GỌI ĐƯỢC!')
    }
    for (const [fn, args] of attendanceCalls(sharedSessionId)) {
      const r = await client.rpc(fn, args)
      want(r.error?.code === PERMISSION_DENIED, `${fn} buổi của lớp người khác → 42501`, r.error?.code ?? 'GỌI ĐƯỢC!')
    }
    const due = await client.rpc('attendance_due')
    if (caller.role === 'teacher') want(!due.error && due.data.sessions.length === 0, 'attendance_due: giáo viên chỉ thấy lớp mình', due.error?.message)
    else want(due.error?.code === PERMISSION_DENIED, 'attendance_due → 42501', due.error?.code ?? 'GỌI ĐƯỢC!')
    for (const fn of NOTIFICATION_CALLS) {
      const r = await client.rpc(fn, fn === 'notification_mark_read' ? { p_ids: null } : {})
      const empty = r.data === null || r.data === 0 || (Array.isArray(r.data) && r.data.length === 0)
      const label = fn === 'notification_mark_read' ? 'gọi được, không trả dữ liệu' : 'không có gì của người khác'
      want(!r.error && empty, `${fn} → ${label}`, r.error?.code ?? JSON.stringify(r.data))
    }
    const scan = await client.rpc('notification_scan')
    want(scan.error?.code === PERMISSION_DENIED, 'notification_scan → bị từ chối', scan.error?.code ?? 'GỌI ĐƯỢC!')
    for (const [fn, args] of STUDENT_CALLS) {
      const r = await client.rpc(fn, { p_student_id: ownStudent.id, ...args })
      want(r.error?.code === PERMISSION_DENIED, `${fn} em không thuộc lớp mình → bị từ chối`, r.error?.code ?? 'ĐỌC ĐƯỢC!')
    }
    for (const [fn, args] of reportCalls(sharedDraft.id, sharedDraft.updated_at)) {
      const r = await client.rpc(fn, args)
      want(r.error?.code === PERMISSION_DENIED, `${fn} báo cáo của người khác → bị từ chối`, r.error?.code ?? 'GỌI ĐƯỢC!')
    }
    // The report data function checks no permission itself, so no client may reach it.
    const data = await client.rpc('learning_report_data', {
      p_student_id: ownStudent.id, p_class_id: sharedClassId, p_from: '2026-11-02', p_to: '2026-11-15', p_final_attempt_id: null,
    })
    want(data.error?.code === PERMISSION_DENIED, 'learning_report_data → bị từ chối', data.error?.code ?? 'GỌI ĐƯỢC!')
    const voided = await client.rpc('tuition_entry_void', { p_entry_id: crypto.randomUUID(), p_reason: 'x' })
    want(voided.error?.code === PERMISSION_DENIED, 'tuition_entry_void → bị từ chối', voided.error?.code ?? 'GỌI ĐƯỢC!')
    for (const fn of ['tuition_student_rows', 'tuition_class_totals']) {
      const r = await client.rpc(fn, { p_class_ids: [sharedClassId] })
      want(r.error?.code === PERMISSION_DENIED, `${fn} (nội bộ) → bị từ chối`, r.error?.code ?? 'GỌI ĐƯỢC!')
    }
  }

  console.log('\n══ chưa đăng nhập (Bearer là anon key) → 401 ══')
  for (const fn of FUNCTIONS) {
    const r = await callFn(fn, env.anonKey)
    want(r.status === 401, `${fn} → 401`, `status ${r.status}`)
  }
} finally {
  for (const undo of cleanups.reverse()) {
    try {
      const result = (await undo()) as { error?: { message: string } | null }
      if (result?.error) console.warn(`  ⚠ dọn thất bại: ${result.error.message}`)
    } catch (err) {
      console.warn(`  ⚠ dọn thất bại: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('ma trận quyền theo role đúng'))
