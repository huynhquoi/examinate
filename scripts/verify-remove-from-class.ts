import { spawn } from 'node:child_process'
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

async function remove(token: string, body: Record<string, unknown>) {
  const res = await fetch(`${env.apiUrl}/functions/v1/manage-users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'remove-from-class', ...body }),
    signal: AbortSignal.timeout(20_000),
  })
  const json = (await res.json().catch(() => null)) as { error?: string; removed?: number } | null
  return { status: res.status, error: json?.error, removed: json?.removed }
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

// Takes one student out in an open transaction and commits only once another session is blocked on that row.
function leaveWhileBlocking(studentId: string) {
  const psql = spawn('docker', ['exec', '-i', 'supabase_db_examinate', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'])
  psql.stdin.end(`begin;
    update public.students set class_id = null where id = '${studentId}';
    \\echo locked
    do $$ begin
      for i in 1..100 loop
        perform pg_stat_clear_snapshot();
        if exists (select 1 from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))) then return; end if;
        perform pg_sleep(0.1);
      end loop;
      raise exception 'không ai chờ khoá';
    end $$;
    commit;`)
  const done = new Promise<number | null>((resolve) => psql.on('close', resolve))
  const locked = new Promise<void>((resolve, reject) => {
    psql.stdout.on('data', (chunk) => String(chunk).includes('locked') && resolve())
    psql.on('error', reject)
    void done.then((code) => reject(new Error(`psql thoát sớm: ${code}`)))
  })
  return { locked, done }
}

try {
  const [{ token: bossToken }, { token: teacherToken }, { token: strangerToken }, { token: learnerToken }] =
    await Promise.all([boss, teacher, stranger, learner].map((u) => signInAs(env, u)))
  const source = await newClass('Nguồn', teacher.id)
  const second = await newClass('Thứ hai', teacher.id)
  const foreign = await newClass('Người khác', stranger.id)
  const mine = await newStudents(4, source)
  const [elsewhere] = await newStudents(1, second)
  const [outsider] = await newStudents(1, foreign)
  const { error: linkError } = await admin.from('students').update({ user_id: learner.id }).eq('id', mine[0])
  if (linkError) throw new Error(`gắn tài khoản thất bại: ${linkError.message}`)

  console.log('\n══ từ chối cả loạt ══')
  for (const [label, id] of Object.entries({ 'em ở lớp khác của mình': elsewhere, 'em lớp người khác': outsider, 'id không tồn tại': crypto.randomUUID() })) {
    const r = await remove(teacherToken, { studentIds: [mine[0], id], classId: source })
    want(r.status === 409 && r.error === 'not_in_class', `lẫn ${label} → 409`, JSON.stringify(r))
  }
  want((await remove(teacherToken, { studentIds: [outsider], classId: foreign })).status === 403, 'lớp người khác → 403')
  want((await remove(strangerToken, { studentIds: mine, classId: source })).status === 403, 'giáo viên khác gỡ học viên lớp mình → 403')
  want((await remove(learnerToken, { studentIds: mine, classId: source })).status === 403, 'học viên → 403')
  want((await remove(bossToken, { studentIds: mine, classId: crypto.randomUUID() })).status === 403, 'admin: lớp không tồn tại → 403')
  for (const [label, body] of Object.entries({
    'danh sách rỗng': { studentIds: [], classId: source },
    'id lặp': { studentIds: [mine[0], mine[0].toUpperCase()], classId: source },
    '51 id': { studentIds: Array.from({ length: 51 }, () => crypto.randomUUID()), classId: source },
    'thiếu classId': { studentIds: mine },
    'classId null': { studentIds: mine, classId: null },
  })) {
    const r = await remove(teacherToken, body)
    want(r.status === 400, `${label} → 400`, JSON.stringify(r))
  }
  want((await countIn(source, mine)) === 4 && (await countIn(second, [elsewhere])) === 1 && (await countIn(foreign, [outsider])) === 1,
    'không em nào rời lớp')

  console.log('\n══ gỡ được ══')
  const own = await remove(teacherToken, { studentIds: mine.slice(0, 2), classId: source })
  want(own.status === 200 && own.removed === 2, 'giáo viên gỡ 2 em → 200', JSON.stringify(own))
  const { data: after } = await admin.from('students').select('id, class_id, user_id').in('id', mine.slice(0, 2))
  want(after?.length === 2 && after.every((s) => s.class_id === null), 'hồ sơ còn, chỉ bỏ lớp')
  want(after?.find((s) => s.id === mine[0])?.user_id === learner.id, 'tài khoản vẫn gắn với hồ sơ')
  want((await countIn(source, mine)) === 2, 'các em khác vẫn ở lớp')
  const again = await remove(teacherToken, { studentIds: mine.slice(0, 2), classId: source })
  want(again.status === 409, 'gửi lại lần hai → 409', JSON.stringify(again))
  const byBoss = await remove(bossToken, { studentIds: mine.slice(2), classId: source })
  want(byBoss.status === 200 && byBoss.removed === 2, 'admin gỡ → 200', JSON.stringify(byBoss))

  console.log('\n══ một em rời lớp đúng lúc đang gỡ ══')
  const racing = await newStudents(3, source)
  const other = leaveWhileBlocking(racing[0])
  await other.locked
  const partial = await remove(teacherToken, { studentIds: racing, classId: source })
  want((await other.done) === 0, 'lệnh gỡ có chờ khoá của phiên kia')
  want(partial.status === 409 && partial.error === 'partial_remove', 'báo gỡ thiếu → 409 partial_remove', JSON.stringify(partial))
  want((await countIn(source, racing)) === 0, 'cả 3 em đều đã rời lớp')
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

process.exit(h.summary('remove-from-class đúng'))
