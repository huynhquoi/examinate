/**
 * Test cờ `is_published` — GV mở / rút đề.
 *
 * Sáu thứ file này bảo vệ:
 *   1. Đề CHƯA mở → `start-attempt` từ chối token (403), không phân biệt lý do
 *   2. GV bật cờ bằng CLIENT KEY (không cần Edge Function) → token dùng được ngay
 *   3. Rút đề → CÙNG token đó lại bị từ chối, kể cả attempt đang `in_progress`
 *   4. GV chỉ bật/tắt được đề CỦA MÌNH — RLS chặn đề của GV khác
 *   5. `anon` KHÔNG đổi được cờ (không có nó thì ai cũng tự mở đề)
 *   6. Rút đề KHÔNG xoá dữ liệu: đáp án đã sync vẫn còn
 *
 * Chạy: npm run verify:publish-toggle
 */
import { createClient } from '@supabase/supabase-js'
import {
  buildAttempt,
  buildExam,
  cleanupAttempt,
  cleanupExam,
  getTeacherId,
  postFunction,
  readAnswerRows,
} from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const START = `${env.apiUrl}/functions/v1/start-attempt`
const SYNC = `${env.apiUrl}/functions/v1/sync-answers`

const h = makeHarness()
const check = h.want

async function signIn(email: string, password: string) {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`đăng nhập ${email}: ${error.message}`)
  return client
}

const teacherId = await getTeacherId(admin)
const gv = await signIn('gv@examinate.local', 'examinate-dev')
const gvKhac = await signIn('test@gmail.com', '123456')

const exam = await buildExam(admin, teacherId, '[PUBLISH-TEST] Đề mở/rút', 5)
const a = await buildAttempt(admin, teacherId, exam.examId, 60)

/** Đọc cờ hiện tại bằng service_role — nguồn sự thật, không qua cache client. */
const readFlag = async (): Promise<boolean | null> => {
  const { data } = await admin.from('exams').select('is_published').eq('id', exam.examId).single()
  return (data?.is_published as boolean | undefined) ?? null
}

try {
  // ── 1. Đề chưa mở → token vô dụng ───────────────────────────────────────
  console.log('\n══ đề chưa mở ══')
  {
    /**
     * Bất biến thật nằm ở DB, không ở fixture: `is_published boolean not null
     * default false`. Nên đề nhập vào (kể cả qua `import_exam`, vốn không set cột này)
     * luôn ĐÓNG. Fixture `buildExam` cố ý mở sẵn để các luồng học sinh chạy được, nên
     * ở đây phải tự đóng lại — bản đầu của phép thử này tin fixture và FAIL oan.
     */
    // Đề tạo KHÔNG khai cột này → phải nhận default `false`.
    const fresh = crypto.randomUUID()
    await admin.from('exams').insert({ id: fresh, title: '[PUBLISH-TEST] default', created_by: teacherId })
    const { data: freshRow } = await admin.from('exams').select('is_published').eq('id', fresh).single()
    check(
      freshRow?.is_published === false,
      'DEFAULT của DB là false → đề mới nhập luôn ĐÓNG',
      String(freshRow?.is_published),
    )
    await admin.from('exams').delete().eq('id', fresh)

    await admin.from('exams').update({ is_published: false }).eq('id', exam.examId)
    check((await readFlag()) === false, 'đề đang ĐÓNG', String(await readFlag()))
    const r = await postFunction(START, { token: a.token })
    check(r.status === 403, 'start-attempt từ chối token → 403', String(r.status))
    check(
      !r.text.includes('is_published') && !r.text.includes('chưa mở'),
      'KHÔNG nói lý do là "đề chưa mở" (không giúp người dò token)',
      r.text.slice(0, 60),
    )
  }

  // ── 2. GV mở đề bằng client key ──────────────────────────────────────────
  console.log('\n══ GV mở đề (không qua Edge Function) ══')
  {
    const { error } = await gv.from('exams').update({ is_published: true }).eq('id', exam.examId)
    check(error === null, 'GV update được bằng client key (RLS cho phép)', error?.message ?? '')
    check((await readFlag()) === true, 'cờ đã bật trong DB', String(await readFlag()))

    const r = await postFunction(START, { token: a.token })
    check(r.status === 200, 'CÙNG token đó GIỜ vào được → 200', String(r.status))
    check(
      (r.json?.questions as unknown[] | undefined)?.length !== undefined,
      'và trả về đề thật',
      `${(r.json?.questions as unknown[] | undefined)?.length} câu`,
    )
  }

  // ── 3. Học sinh làm bài, rồi GV rút đề ──────────────────────────────────
  console.log('\n══ GV rút đề giữa lúc đang thi ══')
  {
    const qid = exam.byNo.get(101)!
    const synced = await postFunction(
      SYNC,
      { token: a.token, answers: { [qid]: 'A' } },
      'text/plain',
    )
    check(synced.status === 200, 'sync được khi đề đang mở', String(synced.status))

    const { error } = await gv.from('exams').update({ is_published: false }).eq('id', exam.examId)
    check(error === null, 'GV rút được đề', error?.message ?? '')

    const after = await postFunction(START, { token: a.token })
    check(after.status === 403, 'token BỊ CHẶN ngay, dù attempt đang in_progress', String(after.status))
    const syncAfter = await postFunction(
      SYNC,
      { token: a.token, answers: { [qid]: 'B' } },
      'text/plain',
    )
    check(syncAfter.status === 403, 'và sync cũng bị chặn — đúng cái làm mất bài nếu bấm nhầm',
      String(syncAfter.status))

    // ── 6. Rút đề KHÔNG xoá dữ liệu ───────────────────────────────────────
    const rows = await readAnswerRows(admin, a.attemptId)
    check(rows.length === 1, 'đáp án đã sync VẪN CÒN (rút ≠ xoá)', `${rows.length} dòng`)
    check(
      (rows[0] as { selected?: string }).selected === 'A',
      'và giữ đúng đáp án lần sync thành công',
      String((rows[0] as { selected?: string }).selected),
    )
  }

  // ── 4. GV khác KHÔNG đổi được cờ đề của mình ────────────────────────────
  console.log('\n══ cách ly giữa hai GV ══')
  {
    await gv.from('exams').update({ is_published: false }).eq('id', exam.examId)
    const { error } = await gvKhac.from('exams').update({ is_published: true }).eq('id', exam.examId)
    // RLS lọc hàng → update không khớp hàng nào; PostgREST không coi đó là lỗi.
    check(
      (await readFlag()) === false,
      'GV KHÁC không bật được cờ (RLS lọc theo created_by)',
      `error=${error?.message ?? 'null'}, cờ=${await readFlag()}`,
    )
    // ĐỐI CHỨNG: chính chủ thì bật được — bằng không phép thử trên xanh vì lý do khác.
    await gv.from('exams').update({ is_published: true }).eq('id', exam.examId)
    check((await readFlag()) === true, 'ĐỐI CHỨNG: chính chủ VẪN bật được')
  }

  // ── 5. anon không đổi được cờ ───────────────────────────────────────────
  console.log('\n══ anon ══')
  {
    await gv.from('exams').update({ is_published: false }).eq('id', exam.examId)
    const anon = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
    const { error } = await anon.from('exams').update({ is_published: true }).eq('id', exam.examId)
    check(
      (await readFlag()) === false,
      'anon KHÔNG tự mở được đề',
      `error=${error?.code ?? 'null'}, cờ=${await readFlag()}`,
    )
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupAttempt(admin, a)
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('mở / rút đề đúng'))
