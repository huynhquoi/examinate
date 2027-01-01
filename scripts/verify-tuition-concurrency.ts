import { spawn, spawnSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const want = h.want
const PSQL = ['exec', '-i', 'supabase_db_examinate', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1']

const teacher = await createUserWithRole(admin, 'teacher')

// Holds the class row and lets go only once `waiters` sessions are queued behind it.
function holdClass(classId: string, waiters: number) {
  const psql = spawn('docker', PSQL)
  psql.stdin.end(`begin;
    select 1 from public.classes where id = '${classId}' for update;
    \\echo locked
    do $$ begin
      for i in 1..100 loop
        perform pg_stat_clear_snapshot();
        if (select count(*) from pg_stat_activity where cardinality(pg_blocking_pids(pid)) > 0 and query ilike '%tuition_entry_%') >= ${waiters} then return; end if;
        perform pg_sleep(0.1);
      end loop;
      raise exception 'không đủ phiên chờ khoá';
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

let classId = ''
try {
  const { client } = await signInAs(env, teacher)
  const { data: cls, error: classError } = await admin
    .from('classes').insert({ name: `Học phí ${crypto.randomUUID().slice(0, 8)}`, teacher_id: teacher.id }).select('id').single()
  if (classError) throw new Error(`tạo lớp thất bại: ${classError.message}`)
  classId = cls.id
  const { data: pupil, error: pupilError } = await admin
    .from('students').insert({ full_name: 'HS thử', class_id: classId, created_by: teacher.id }).select('id').single()
  if (pupilError) throw new Error(`tạo học viên thất bại: ${pupilError.message}`)

  const add = (kind: string, amount: number, requestId: string = crypto.randomUUID()) =>
    client.rpc('tuition_entry_add', {
      p_request_id: requestId, p_class_id: classId, p_student_id: pupil.id, p_kind: kind, p_amount: amount,
      p_paid_on: '2026-12-01', p_method: 'cash', p_note: null,
    }).then((r) => r)
  const net = async () => (await client.rpc('class_tuition', { p_class_id: classId })).data?.students?.[0]?.net

  const paid = await add('payment', 1000)
  if (paid.error) throw new Error(`ghi khoản thu thất bại: ${paid.error.message}`)

  console.log('\n══ hai lệnh hoàn cùng lúc, tiền chỉ đủ cho một ══')
  const first = holdClass(classId, 2)
  await first.locked
  const refunds = await Promise.all([add('refund', 700), add('refund', 700)])
  want((await first.done) === 0, 'cả hai lệnh cùng chờ khoá của lớp')
  want(refunds.filter((r) => !r.error).length === 1, 'đúng một lệnh hoàn được ghi')
  want(refunds.some((r) => r.error?.message === 'refund_exceeds_paid'), 'lệnh kia → refund_exceeds_paid')
  want((await net()) === 300, 'còn lại 300, không âm')

  console.log('\n══ gửi trùng cùng một yêu cầu ══')
  const requestId = crypto.randomUUID()
  const second = holdClass(classId, 2)
  await second.locked
  const twins = await Promise.all([add('payment', 500, requestId), add('payment', 500, requestId)])
  want((await second.done) === 0, 'cả hai lần gửi cùng chờ khoá của lớp')
  want(twins.every((r) => !r.error) && twins[0].data === twins[1].data, 'hai lần gửi trả về cùng một khoản')
  want((await net()) === 800, 'chỉ cộng tiền một lần')
} finally {
  if (classId) {
    // service_role has no access to the ledger, so the fixture rows are removed as postgres.
    const wiped = spawnSync('docker', [...PSQL, '-c', `delete from public.tuition_entries where class_id = '${classId}'`])
    if (wiped.status !== 0) console.warn(`  ⚠ dọn sổ thu thất bại: ${wiped.stderr}`)
  }
  await admin.from('students').delete().eq('created_by', teacher.id)
  await admin.from('classes').delete().eq('teacher_id', teacher.id)
  const { error } = await teacher.cleanup()
  if (error) console.warn(`  ⚠ dọn thất bại: ${error.message}`)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('ghi học phí đồng thời đúng'))
