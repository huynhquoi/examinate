import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const RUN = crypto.randomUUID().slice(0, 8)
const mail = (label: string) => `${label}-${RUN}@test.local`
const PASSWORD_RE = /^[a-zA-Z2-9]{10}$/

type Reply = { status: number; json: Record<string, unknown> | null }

const issued = (r: Reply) => String(r.json?.password)
const issuedOnce = (r: Reply) => PASSWORD_RE.test(issued(r)) && JSON.stringify(r.json).split(issued(r)).length === 2
const canSignIn = (email: string, password: string) => signInAs(env, { email, password }).then(() => true, () => false)

async function post(fn: string, body: unknown, token: string): Promise<Reply> {
  const res = await fetch(`${env.apiUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  })
  return { status: res.status, json: (await res.json().catch(() => null)) as Reply['json'] }
}

async function authUsersOf(run: string) {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
  return data.users.filter((u) => u.email?.endsWith(`-${run}@test.local`))
}

const studentRow = async (id: string) =>
  (await admin.from('students').select('id, full_name, user_id, created_by').eq('id', id).maybeSingle()).data

const boss = await createUserWithRole(admin, 'admin')
const otherTeacher = await createUserWithRole(admin, 'teacher')
const { data: cls } = await admin.from('classes').insert({ name: `Lớp ${RUN}`, teacher_id: boss.id }).select('id').single()
const classId = String(cls?.id)

try {
  const { client: bossClient, token } = await signInAs(env, boss)
  const manage = (action: string, body: Record<string, unknown> = {}, as = token) =>
    post('manage-users', { action, classId, ...body }, as)

  console.log('\n══ tạo học viên ══')
  const plain = await manage('create-student', { fullName: '  Học  viên A ', studentCode: 'HS1' })
  const plainId = String(plain.json?.studentId)
  want(plain.status === 200, 'không email → tạo được, chưa có tài khoản', JSON.stringify(plain.json))
  want((await studentRow(plainId))?.full_name === 'Học viên A', 'gộp khoảng trắng trong tên')
  want((await studentRow(plainId))?.user_id === null, 'user_id NULL')

  const full = await manage('create-student', { fullName: 'Học viên B', email: ` ${mail('B').toUpperCase()} `, withPassword: true })
  const fullId = String(full.json?.studentId)
  want(full.status === 200, 'có email + mật khẩu → 200', `status ${full.status}`)
  const firstPassword = issued(full)
  want(issuedOnce(full), 'mật khẩu do server sinh, trả về đúng một lần')
  want(plain.json?.password === null, 'không xin mật khẩu → password null')
  const accountId = String((await studentRow(fullId))?.user_id)
  const { data: profile } = await admin.from('profiles').select('role').eq('user_id', accountId).maybeSingle()
  want(profile?.role === 'student', 'profile luôn là student', profile?.role)

  const forged = await manage('create-student', { fullName: 'Giả role', email: mail('forged'), role: 'admin' })
  const forgedAccount = (await studentRow(String(forged.json?.studentId)))?.user_id
  const { data: forgedProfile } = await admin.from('profiles').select('role').eq('user_id', forgedAccount).maybeSingle()
  want(forgedProfile?.role === 'student', 'tham số role trong body bị bỏ qua', forgedProfile?.role)

  console.log('\n══ học viên đăng nhập, gọi function bằng Bearer ══')
  const student = await signInAs(env, { email: mail('b'), password: firstPassword })
  const hub = await post('practice-hub', {}, student.token)
  want(hub.status === 200 && hub.json?.studentName === 'Học viên B', 'practice-hub ra đúng em', JSON.stringify(hub.json?.studentName))

  const change = await student.client.auth.updateUser({ email: mail('hijack') })
  const { data: afterChange } = await admin.auth.admin.getUserById(accountId)
  want(afterChange.user?.email === mail('b'), 'học viên tự đổi email → email KHÔNG đổi', `${afterChange.user?.email} ${change.error?.code ?? ''}`)

  console.log('\n══ email trùng, dữ liệu sai → không để lại rác ══')
  const { count: before } = await admin.from('students').select('id', { count: 'exact', head: true }).eq('created_by', boss.id)
  const dup = await manage('create-student', { fullName: 'Trùng email', email: mail('b') })
  want(dup.status === 409 && dup.json?.error === 'email_taken', 'email trùng → 409 email_taken', JSON.stringify(dup.json))
  for (const [label, body] of Object.entries({
    'tự gửi mật khẩu': { fullName: 'X', email: mail('x'), password: 'tu-chon-123' },
    'withPassword không phải boolean': { fullName: 'X', email: mail('x'), withPassword: 'true' },
    'email sai': { fullName: 'X', email: 'khong-phai-email' },
    'mật khẩu mà không có email': { fullName: 'X', withPassword: true },
    'tên rỗng': { fullName: '   ' },
  })) {
    const r = await manage('create-student', body)
    want(r.status === 400, `${label} → 400`, `status ${r.status}`)
  }
  const { count: after } = await admin.from('students').select('id', { count: 'exact', head: true }).eq('created_by', boss.id)
  want(before === after, 'hàng students đã hoàn tác', `${before} → ${after}`)
  want((await manage('khong-co')).status === 400 && (await manage('toString')).status === 400, 'action lạ → 400')

  console.log('\n══ cấp tài khoản song song cho CÙNG một em → đúng một tài khoản ══')
  const race = await Promise.all([1, 2, 3, 4].map((i) => manage('set-account', { studentId: plainId, email: mail(`race${i}`) })))
  const raced = (await authUsersOf(RUN)).filter((u) => u.email?.startsWith('race'))
  want(raced.length === 1, 'không còn tài khoản mồ côi', `${race.map((r) => r.status).join()} → ${raced.length} user`)
  want(race.some((r) => r.status === 409), 'có request thật sự đua (409) → nhánh hoàn tác đã chạy', race.map((r) => r.status).join())
  want((await studentRow(plainId))?.user_id === raced[0]?.id, 'học viên trỏ đúng tài khoản còn lại')

  console.log('\n══ đổi email, đặt lại mật khẩu ══')
  const { error: identityError } = await admin.auth.admin.getUserById(accountId)
  if (identityError) throw identityError
  const moved = await manage('set-account', { studentId: fullId, email: mail('b2') })
  want(moved.status === 200, 'đổi email → 200', JSON.stringify(moved.json))
  want((await post('practice-hub', {}, student.token)).status === 403, 'phiên đăng nhập bằng email cũ bị cắt NGAY')
  want((await studentRow(fullId))?.user_id === accountId, 'giữ nguyên tài khoản → lịch sử không mất')
  want(moved.json?.password === null && (await canSignIn(mail('b2'), firstPassword)), 'đăng nhập được bằng email mới, mật khẩu cũ')
  want((await manage('set-account', { studentId: fullId, email: String(raced[0]?.email) })).status === 409, 'đổi sang email đã dùng → 409')

  const reset = await manage('reset-password', { studentId: fullId })
  const secondPassword = issued(reset)
  want(reset.status === 200 && issuedOnce(reset), 'đặt lại mật khẩu → 200, server sinh', `status ${reset.status}`)
  const oldPw = await canSignIn(mail('b2'), firstPassword)
  const newPw = await canSignIn(mail('b2'), secondPassword)
  want(!oldPw && newPw, 'mật khẩu cũ hết dùng, mật khẩu mới dùng được')

  console.log('\n══ mật khẩu trong body bị từ chối ở mọi action ══')
  for (const action of ['create-student', 'set-account', 'reset-password', 'create-teacher', 'set-role', 'set-user-password']) {
    const r = await manage(action, { studentId: fullId, userId: accountId, fullName: 'X', email: mail('pw'), role: 'teacher', password: '12345678' })
    want(r.status === 400, `${action} kèm password → 400`, `status ${r.status}`)
  }
  want((await manage('bulk-create', { rows: [{ fullName: 'Có mật khẩu', email: mail('pw'), password: '12345678' }] })).status === 400, 'bulk-create có dòng kèm password → 400')
  want(!(await canSignIn(mail('b2'), '12345678')) && (await canSignIn(mail('b2'), secondPassword)), 'mật khẩu cũ còn nguyên')
  want(!(await authUsersOf(RUN)).some((u) => u.email === mail('pw')), 'không tài khoản nào được tạo')

  console.log('\n══ dán danh sách ══')
  const bulk = await manage('bulk-create', { rows: [
    { fullName: 'Bulk 1' }, { fullName: 'Bulk 2', email: mail('bulk2') }, { fullName: 'Bulk 3', email: mail('b2') }, null,
  ] })
  const oks = ((bulk.json?.results ?? []) as { ok: boolean }[]).map((r) => r.ok).join()
  want(oks === 'true,true,false,false', 'dòng sai không chặn dòng đúng', oks)
  const again = await manage('bulk-create', { rows: [{ fullName: ' bulk  1 ', email: mail('bulk1') }] })
  want(((again.json?.results ?? []) as { ok: boolean }[])[0]?.ok === false, 'dán lại học viên đã có → từ chối, không sinh học viên thứ hai')
  const { data: secondClass } = await admin.from('classes').insert({ name: `Lớp 2 ${RUN}`, teacher_id: boss.id }).select('id').single()
  const namesake = await manage('bulk-create', { classId: secondClass?.id, rows: [{ fullName: 'Bulk 1' }] })
  want(((namesake.json?.results ?? []) as { ok: boolean }[])[0]?.ok === true, 'trùng tên nhưng ở lớp khác → thêm được')
  want((await manage('bulk-create', { rows: Array.from({ length: 51 }, () => ({ fullName: 'Y' })) })).status === 400, '51 dòng → 400')

  console.log('\n══ danh sách ══')
  const { data: list } = await bossClient.rpc('admin_list_students')
  const listed = (list ?? []) as { id: string; email: string | null }[]
  want(listed.find((s) => s.id === fullId)?.email === mail('b2'), 'admin_list_students có email')
  const { data: studentList } = await student.client.rpc('admin_list_students')
  want((studentList ?? []).length === 0, 'học viên gọi admin_list_students → 0 hàng')

  console.log('\n══ quyền ══')
  want((await manage('create-student', { fullName: 'Z', classId: undefined })).status === 400, 'thiếu classId → 400')
  let { token: studentToken } = await signInAs(env, { email: mail('b2'), password: secondPassword })
  want((await manage('delete-student', { studentId: fullId }, studentToken)).status === 403, 'student → 403')
  const { token: otherToken } = await signInAs(env, otherTeacher)
  for (const action of ['create-student', 'bulk-create', 'move-student', 'update-student', 'set-account', 'reset-password', 'delete-student']) {
    const r = await manage(action, { studentId: fullId, fullName: 'Chiếm', email: mail('steal'), rows: [{ fullName: 'Chiếm' }] }, otherToken)
    want(r.status === 403, `giáo viên khác ${action} vào lớp không phải của mình → 403`, `status ${r.status}`)
  }

  console.log('\n══ giáo viên với lớp của mình ══')
  const { data: ownClass } = await admin.from('classes').insert({ name: `Lớp GV ${RUN}`, teacher_id: otherTeacher.id }).select('id').single()
  const byTeacher = await manage('create-student', { fullName: 'Của GV', email: mail('gv-hs'), classId: ownClass?.id }, otherToken)
  const theirs = String(byTeacher.json?.studentId)
  want(byTeacher.status === 200, 'tạo học viên trong lớp mình → 200', JSON.stringify(byTeacher.json))
  want((await manage('move-student', { studentId: theirs, classId }, otherToken)).status === 403, 'đẩy học viên sang lớp người khác → 403')
  want((await manage('move-student', { studentId: fullId, classId: ownClass?.id }, otherToken)).status === 403, 'kéo học viên lớp khác về lớp mình → 403')
  want((await manage('update-student', { studentId: theirs, fullName: 'Của GV 2' }, otherToken)).status === 200, 'sửa học viên lớp mình → 200')

  const theirAccount = String((await studentRow(theirs))?.user_id)
  await manage('set-disabled', { userId: theirAccount, disabled: true })
  for (const [action, extra] of [['set-account', { email: mail('gv-hs2') }], ['reset-password', {}], ['delete-student', {}]] as const) {
    const r = await manage(action, { studentId: theirs, ...extra }, otherToken)
    want(r.status === 403 && r.json?.error === 'account_disabled', `giáo viên ${action} em bị admin vô hiệu → 403 account_disabled`, JSON.stringify(r.json))
  }
  const { data: stillOff } = await admin.from('profiles').select('is_disabled').eq('user_id', theirAccount).maybeSingle()
  const { data: kept } = await admin.auth.admin.getUserById(theirAccount)
  want(stillOff?.is_disabled === true && kept.user?.email === mail('gv-hs'), 'tài khoản còn nguyên và vẫn bị vô hiệu')
  want((await manage('reset-password', { studentId: theirs })).status === 200, 'admin vẫn đặt lại mật khẩu được')
  await manage('set-disabled', { userId: theirAccount, disabled: false })
  want((await manage('reset-password', { studentId: theirs }, otherToken)).status === 200, 'ĐỐI CHỨNG: bật lại thì giáo viên đặt lại được')
  want((await manage('move-student', { studentId: theirs })).status === 200, 'admin chuyển sang lớp khác → 200')
  want((await manage('update-student', { studentId: theirs, fullName: 'X' }, otherToken)).status === 403, 'giáo viên cũ mất quyền ngay sau khi chuyển lớp')
  await admin.from('classes').delete().eq('id', ownClass?.id)

  const { data: own } = await admin.from('students')
    .insert({ full_name: 'Chính admin', created_by: boss.id, user_id: boss.id }).select('id').single()
  want((await manage('delete-student', { studentId: own?.id })).status === 403, 'hàng luyện tập của admin KHÔNG sửa/xoá được qua action học viên')
  want(!((await bossClient.rpc('admin_list_students')).data as { id: string }[]).some((s) => s.id === own?.id), 'và không hiện trong danh sách')

  console.log('\n══ admin quản lý người dùng ══')
  const roleOf = async (userId: string) => (await admin.from('profiles').select('role, is_disabled').eq('user_id', userId).maybeSingle()).data
  const made = await manage('create-teacher', { fullName: 'GV mới', email: mail('gvm'), withPassword: true, role: 'admin' })
  const newTeacher = String(made.json?.userId)
  want(made.status === 200 && (await roleOf(newTeacher))?.role === 'teacher', 'create-teacher → teacher, bỏ qua role trong body', `status ${made.status}`)
  want(issuedOnce(made), 'mật khẩu do server sinh, trả về đúng một lần')
  const { count: rowsBefore } = await admin.from('students').select('id', { count: 'exact', head: true }).eq('created_by', boss.id)
  want((await manage('create-teacher', { fullName: 'Trùng', email: mail('gvm') })).status === 409, 'email trùng → 409')
  const { count: rowsAfter } = await admin.from('students').select('id', { count: 'exact', head: true }).eq('created_by', boss.id)
  want(rowsBefore === rowsAfter, 'hàng students của giáo viên lỗi đã hoàn tác')
  const { client: gvClient, token: gvToken } = await signInAs(env, { email: mail('gvm'), password: issued(made) })
  want((await post('practice-hub', {}, gvToken)).status === 200, 'giáo viên mới tự luyện tập được')
  want(!((await bossClient.rpc('admin_list_students')).data as { full_name: string }[]).some((s) => s.full_name === 'GV mới'), 'giáo viên không hiện trong danh sách học viên')

  const { data: gvClass } = await gvClient.from('classes').insert({ name: `GVM ${RUN}` }).select('id').single()
  const demote = await manage('set-role', { userId: newTeacher, role: 'student' })
  want(demote.status === 409 && demote.json?.error === 'has_classes', 'hạ giáo viên còn lớp → 409 has_classes', JSON.stringify(demote.json))
  want((await manage('reassign-class', { classId: gvClass?.id, teacherId: accountId })).status === 400, 'giao lớp cho học viên → 400')
  const { data: sameName } = await admin.from('classes').insert({ name: `gvm ${RUN}`, teacher_id: otherTeacher.id }).select('id').single()
  want((await manage('reassign-class', { classId: gvClass?.id, teacherId: otherTeacher.id })).json?.error === 'class_name_taken', 'trùng tên lớp → 409 class_name_taken')
  await admin.from('classes').delete().eq('id', sameName?.id)
  want((await manage('reassign-class', { classId: gvClass?.id, teacherId: otherTeacher.id })).status === 200, 'chuyển lớp cho giáo viên khác → 200')
  want((await gvClient.from('classes').select('id')).data?.length === 0, 'giáo viên cũ không còn thấy lớp')
  await admin.from('classes').delete().eq('id', gvClass?.id)
  want((await manage('set-role', { userId: newTeacher, role: 'student' })).status === 200 && (await roleOf(newTeacher))?.role === 'student', 'hết lớp → hạ được')

  const promotion = await manage('set-role', { userId: accountId, role: 'teacher' })
  want(promotion.status === 200 && issuedOnce(promotion), 'nâng học viên thành giáo viên → 200, kèm mật khẩu mới', `status ${promotion.status}`)
  want((await roleOf(accountId))?.role === 'teacher', 'role đã là teacher')
  want(!(await canSignIn(mail('b2'), secondPassword)), 'được nâng thì mật khẩu cũ hết dùng được')
  want((await post('practice-hub', {}, studentToken)).status === 403, 'được nâng thì phiên cũ bị cắt')
  studentToken = (await signInAs(env, { email: mail('b2'), password: issued(promotion) })).token
  want((await manage('set-role', { userId: accountId, role: 'teacher' })).json?.password === null, 'đã là giáo viên → không đổi mật khẩu')
  const { data: promoted } = await admin.from('students').select('class_id').eq('id', fullId).single()
  want(promoted?.class_id === null, 'được nâng thì rời lớp')
  want((await manage('set-role', { userId: accountId, role: 'student' })).status === 200, 'hạ lại → 200')
  await admin.from('students').update({ class_id: classId }).eq('id', fullId)

  want((await manage('set-role', { userId: accountId, role: 'admin' })).status === 400, "role 'admin' → 400")
  for (const [action, extra] of [
    ['set-role', { role: 'student' }], ['set-disabled', { disabled: true }], ['set-user-password', {}], ['delete-orphan', {}],
  ] as const) {
    want((await manage(action, { userId: boss.id, ...extra })).status === 409, `${action} lên chính mình/admin → 409`)
  }
  want((await roleOf(boss.id))?.role === 'admin' && (await roleOf(boss.id))?.is_disabled === false, 'admin còn nguyên')
  want((await manage('set-disabled', { userId: accountId, disabled: 'true' })).status === 400, 'disabled không phải boolean → 400')

  const renewed = await manage('set-user-password', { userId: newTeacher })
  want(renewed.status === 200 && issuedOnce(renewed), 'tạo mật khẩu mới → 200', `status ${renewed.status}`)
  want(await canSignIn(mail('gvm'), issued(renewed)), 'mật khẩu mới dùng được')

  want((await manage('delete-orphan', { userId: accountId })).status === 409, 'xoá tài khoản đang có hồ sơ → 409')
  for (const role of [null, 'student', 'teacher'] as const) {
    const orphan = await createUserWithRole(admin, role)
    want((await manage('delete-orphan', { userId: orphan.id })).status === 200, `xoá tài khoản thiếu hồ sơ (${role ?? 'không profile'}) → 200`)
    want((await admin.auth.admin.getUserById(orphan.id)).data.user === null, 'tài khoản đã mất')
  }

  console.log('\n══ tài khoản không hợp lệ ══')
  want((await post('practice-hub', {}, studentToken)).status === 200, 'ĐỐI CHỨNG: tài khoản đang hoạt động → 200')
  want((await manage('set-disabled', { userId: accountId, disabled: true })).status === 200, 'admin vô hiệu hoá → 200')
  want((await post('practice-hub', {}, studentToken)).status === 403, 'tài khoản bị vô hiệu → 403 dù token còn hạn')
  want((await manage('set-disabled', { userId: accountId, disabled: false })).status === 200, 'admin bật lại → 200')
  const badSignature = `${studentToken.slice(0, studentToken.lastIndexOf('.'))}.AAAA`
  want((await post('practice-hub', {}, badSignature)).status === 403, 'JWT sai chữ ký → 403')
  want((await post('practice-hub', { studentId: fullId }, env.anonKey)).status === 403, 'anon key + studentId trong body → 403')

  console.log('\n══ xoá giáo viên cũ từng tạo học viên ══')
  const { data: exTeacherRow } = await admin.from('students').select('id').eq('user_id', newTeacher).single()
  const { data: madeByEx } = await admin.from('students').insert({ full_name: 'Của GV cũ', created_by: newTeacher }).select('id').single()
  want((await manage('delete-student', { studentId: exTeacherRow?.id })).status === 200, 'xoá → 200 dù còn học viên do người này tạo')
  want((await admin.auth.admin.getUserById(newTeacher)).data.user === null, 'tài khoản giáo viên cũ đã mất')
  want((await studentRow(String(madeByEx?.id)))?.created_by === boss.id, 'học viên họ tạo chuyển dấu vết sang người xoá')

  console.log('\n══ xoá học viên ══')
  want((await manage('delete-student', { studentId: fullId })).status === 200, 'xoá → 200')
  want((await studentRow(fullId)) === null, 'hàng students mất')
  want((await admin.auth.admin.getUserById(accountId)).data.user === null, 'tài khoản Auth mất theo')
} finally {
  await admin.from('students').delete().in('created_by', [boss.id, otherTeacher.id])
  await admin.from('classes').delete().eq('teacher_id', boss.id)
  for (const u of await authUsersOf(RUN)) await admin.auth.admin.deleteUser(u.id)
  for (const u of [boss, otherTeacher]) {
    const { error } = await u.cleanup()
    if (error) console.warn(`  ⚠ dọn thất bại: ${error.message}`)
  }
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('manage-users đúng'))
