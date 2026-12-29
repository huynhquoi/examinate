import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const RUN = crypto.randomUUID().slice(0, 8)

const boss = await createUserWithRole(admin, 'admin')
const teacher = await createUserWithRole(admin, 'teacher')
const stranger = await createUserWithRole(admin, 'teacher')
const learner = await createUserWithRole(admin, 'student')

async function move(token: string, body: Record<string, unknown>) {
  const res = await fetch(`${env.apiUrl}/functions/v1/manage-users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'move-students', ...body }),
    signal: AbortSignal.timeout(20_000),
  })
  const json = (await res.json().catch(() => null)) as { error?: string; moved?: number } | null
  return { status: res.status, error: json?.error, moved: json?.moved }
}

async function newClass(label: string, teacherId: string) {
  const { data, error } = await admin.from('classes').insert({ name: `${label} ${RUN}`, teacher_id: teacherId }).select('id').single()
  if (error || !data) throw new Error(`tạo lớp thất bại: ${error?.message}`)
  return data.id as string
}

async function newStudents(count: number, classId: string | null) {
  const rows = Array.from({ length: count }, (_, i) => ({ full_name: `Bulk ${RUN} ${i}`, class_id: classId, created_by: boss.id }))
  const { data, error } = await admin.from('students').insert(rows).select('id')
  if (error || !data) throw new Error(`tạo học viên thất bại: ${error?.message}`)
  return data.map((r) => r.id as string)
}

async function countIn(classId: string, ids: string[]) {
  const { count } = await admin.from('students').select('id', { count: 'exact', head: true }).eq('class_id', classId).in('id', ids)
  return count
}

try {
  const [{ token: bossToken }, { token: teacherToken }, { token: strangerToken }, { token: learnerToken }] =
    await Promise.all([boss, teacher, stranger, learner].map((u) => signInAs(env, u)))
  const source = await newClass('Nguồn', teacher.id)
  const second = await newClass('Thứ hai', teacher.id)
  const foreign = await newClass('Người khác', stranger.id)
  const mine = await newStudents(20, source)
  const waiting = await newStudents(10, null)
  const outsiders = await newStudents(1, foreign)

  console.log('\n══ admin ══')
  const thirty = [...mine, ...waiting]
  const all = await move(bossToken, { studentIds: thirty, classId: second })
  want(all.status === 200 && all.moved === 30, 'chuyển 30 em trong một lần gọi', JSON.stringify(all))
  want((await countIn(second, thirty)) === 30, 'cả 30 em đã ở lớp mới')

  const { data: staffRow } = await admin.from('students')
    .insert({ full_name: 'Hàng của GV', created_by: boss.id, user_id: teacher.id }).select('id').single()
  const withStaff = await move(bossToken, { studentIds: [mine[0], staffRow?.id], classId: source })
  want(withStaff.status === 403, 'lẫn hàng của giáo viên → 403', JSON.stringify(withStaff))
  const ghost = await move(bossToken, { studentIds: [mine[0], crypto.randomUUID()], classId: source })
  want(ghost.status === 403, 'lẫn id không tồn tại → 403', JSON.stringify(ghost))
  want((await countIn(second, thirty)) === 30, 'cả loạt bị từ chối, không em nào đổi lớp')

  const fifty = await newStudents(50, null)
  const boundary = await move(bossToken, { studentIds: fifty, classId: second })
  want(boundary.status === 200 && boundary.moved === 50, 'đúng 50 em (giới hạn trên) → 200', JSON.stringify(boundary))

  const { data: linkedRow, error: linkedError } = await admin.from('students')
    .insert({ full_name: `Bulk ${RUN} có tài khoản HV`, created_by: boss.id, user_id: learner.id }).select('id').single()
  if (linkedError || !linkedRow) throw new Error(`tạo hồ sơ thất bại: ${linkedError?.message}`)
  const linkedMove = await move(bossToken, { studentIds: [linkedRow.id], classId: source })
  want(linkedMove.status === 200 && linkedMove.moved === 1, 'hồ sơ gắn tài khoản học viên (không phải nhân viên) → chuyển được', JSON.stringify(linkedMove))

  console.log('\n══ body sai → 400 ══')
  for (const [label, studentIds] of Object.entries({
    'danh sách rỗng': [],
    'id lặp': [mine[0], mine[0]],
    'id lặp khác hoa thường': [mine[0], mine[0].toUpperCase()],
    '51 id': Array.from({ length: 51 }, () => crypto.randomUUID()),
    'không phải uuid': ['abc'],
    'không phải mảng': mine[0],
    'thiếu studentIds': undefined,
  })) {
    const r = await move(bossToken, { studentIds, classId: source })
    want(r.status === 400, `${label} → 400`, `status ${r.status}`)
  }
  want((await move(bossToken, { studentIds: [mine[0]] })).status === 400, 'thiếu classId → 400')
  const unknownClass = await move(bossToken, { studentIds: [mine[0]], classId: crypto.randomUUID() })
  want(unknownClass.status === 403, 'lớp không tồn tại → 403', JSON.stringify(unknownClass))
  const badClass = await move(bossToken, { studentIds: [mine[0]], classId: 'abc' })
  want(badClass.status === 400 || badClass.status === 403, 'classId không phải uuid → 400 hoặc 403', `status ${badClass.status}`)
  want((await countIn(second, [mine[0]])) === 1, 'classId lỗi không làm em nào đổi lớp')

  console.log('\n══ giáo viên ══')
  const own = await move(teacherToken, { studentIds: mine, classId: source })
  want(own.status === 200 && own.moved === 20, 'chuyển giữa hai lớp của mình → 200', JSON.stringify(own))
  want((await move(teacherToken, { studentIds: mine, classId: foreign })).status === 403, 'đẩy sang lớp người khác → 403')
  want((await move(teacherToken, { studentIds: [mine[0], ...outsiders], classId: second })).status === 403, 'lẫn một em lớp người khác → 403')
  want((await move(strangerToken, { studentIds: mine, classId: foreign })).status === 403, 'giáo viên khác kéo về lớp mình → 403')
  want((await countIn(source, mine)) === 20 && (await countIn(foreign, outsiders)) === 1, 'không em nào đổi lớp')
  want((await move(learnerToken, { studentIds: mine, classId: source })).status === 403, 'học viên → 403')
  const loose = await newStudents(1, null)
  want((await move(teacherToken, { studentIds: loose, classId: source })).status === 403, 'giáo viên kéo em chưa xếp lớp (ngoài phạm vi) → 403')
  want((await countIn(source, loose)) === 0, 'em chưa xếp lớp vẫn chưa vào lớp nào')
  const anon = await fetch(`${env.apiUrl}/functions/v1/manage-users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'move-students', studentIds: [mine[0]], classId: source }),
    signal: AbortSignal.timeout(20_000),
  })
  want(anon.status === 401, 'không có token → 401', `status ${anon.status}`)
} finally {
  await admin.from('students').delete().eq('created_by', boss.id)
  await admin.from('classes').delete().in('teacher_id', [teacher.id, stranger.id])
  for (const u of [boss, teacher, stranger, learner]) {
    const { error } = await u.cleanup()
    if (error) console.warn(`  ⚠ dọn thất bại: ${error.message}`)
  }
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('move-students đúng'))
