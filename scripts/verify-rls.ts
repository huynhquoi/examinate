/**
 * Verify RLS — CLAUDE.md NEVER #1, #2.
 *
 * Kiểm ĐÚNG bề mặt tấn công thật: PostgREST với anon key. Đó là thứ học sinh mở
 * DevTools sẽ dùng, không phải psql.
 *
 * BẪY PHẢI TRÁNH: anon query trả 0 dòng vì bảng RỖNG cũng "trông như" RLS đang
 * chặn. Nên script này seed dữ liệu thật trước, rồi kiểm cả hai chiều:
 * anon phải bị chặn, VÀ service_role phải đọc được (chứng minh dữ liệu có thật).
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'

const DENIED_TABLES = [
  'questions',
  'question_groups',
  'attempt_answers',
  'score_conversion',
] as const

const env = readLocalSupabaseEnv()
const anon = createClient(env.apiUrl, env.anonKey)
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

let failed = 0
const check = (ok: boolean, label: string, detail = '') => {
  if (!ok) failed++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  — ${detail}` : ''}`)
}

// ── Seed dữ liệu thật ────────────────────────────────────────────────────────
const email = `gv-verify-${Date.now()}@examinate.local`
const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
  email,
  password: 'verify-only-not-a-real-account',
  email_confirm: true,
})
if (userErr) throw new Error(`Không tạo được user GV test: ${userErr.message}`)
const teacherId = userRes.user.id

const { data: exam } = await admin
  .from('exams')
  .insert({ title: 'Đề verify RLS', created_by: teacherId })
  .select('id')
  .single()
if (!exam) throw new Error('Không insert được exam')

const { data: group } = await admin
  .from('question_groups')
  .insert({ exam_id: exam.id, part: 5, order_index: 0 })
  .select('id')
  .single()
if (!group) throw new Error('Không insert được question_group')

const { data: question, error: qErr } = await admin
  .from('questions')
  .insert({
    group_id: group.id,
    exam_id: exam.id,
    part: 5,
    question_no: 101,
    question_text: 'Câu hỏi mồi để kiểm RLS.',
    option_a: 'A',
    option_b: 'B',
    option_c: 'C',
    option_d: 'D',
    correct_answer: 'B',
    explanation: 'GIẢI THÍCH BÍ MẬT — không được lộ.',
  })
  .select('id')
  .single()
if (qErr || !question) throw new Error(`Không insert được question: ${qErr?.message}`)

// Chuỗi student → attempt → answer, để phép thử "service_role đọc được" trên
// attempt_answers có ý nghĩa. Bảng rỗng thì phép thử đó vô giá trị.
const { data: student } = await admin
  .from('students')
  .insert({ full_name: 'HS verify RLS', created_by: teacherId })
  .select('id')
  .single()
if (!student) throw new Error('Không insert được student')

const { data: attempt } = await admin
  .from('exam_attempts')
  .insert({
    exam_id: exam.id,
    student_id: student.id,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
  })
  .select('id')
  .single()
if (!attempt) throw new Error('Không insert được exam_attempt')

const { error: aErr } = await admin
  .from('attempt_answers')
  .insert({ attempt_id: attempt.id, question_id: question.id, selected: 'B' })
if (aErr) throw new Error(`Không insert được attempt_answer: ${aErr.message}`)

await admin
  .from('score_conversion')
  .insert({ section: 'reading', raw_correct: 100, scaled: 495 })

console.log('\n══ anon PHẢI bị chặn trên 4 bảng cấm ══')
for (const table of DENIED_TABLES) {
  const { data, error } = await anon.from(table).select('*').limit(5)
  const blocked = !!error || (data?.length ?? 0) === 0
  check(blocked, `anon → ${table.padEnd(17)}`, error ? `lỗi: ${error.code}` : `${data?.length ?? 0} dòng`)
}

console.log('\n══ service_role PHẢI đọc được (chứng minh dữ liệu có thật) ══')
for (const table of DENIED_TABLES) {
  const { data, error } = await admin.from(table).select('*').limit(5)
  const n = data?.length ?? 0
  check(!error && n > 0, `service_role → ${table.padEnd(17)}`, error ? error.message : `${n} dòng`)
}

console.log('\n══ anon KHÔNG được thấy correct_answer / explanation ══')
{
  const { data, error } = await anon.from('questions').select('correct_answer, explanation')
  const body = JSON.stringify({ data, error })
  check(!data?.length, 'anon select thẳng 2 cột bí mật', error ? `lỗi: ${error.code}` : 'trả về dữ liệu!')
  check(!/GIẢI THÍCH BÍ MẬT/.test(body), 'response không chứa nội dung explanation')
}

console.log('\n══ anon PHẢI bị chặn ghi ══')
{
  const { error } = await anon.from('attempt_answers').insert({
    attempt_id: attempt.id,
    question_id: question.id,
    selected: 'A',
  })
  check(!!error, 'anon insert attempt_answers', error ? `lỗi: ${error.code}` : 'GHI ĐƯỢC!')
}
{
  // Sửa đáp án của người khác — thử bằng UPDATE thay vì INSERT.
  const { error } = await anon
    .from('attempt_answers')
    .update({ selected: 'A' })
    .eq('attempt_id', attempt.id)
  check(!!error, 'anon update attempt_answers', error ? `lỗi: ${error.code}` : 'SỬA ĐƯỢC!')
}

console.log('\n══ anon với bảng GV: bị chặn khi chưa đăng nhập ══')
for (const table of ['exams', 'students', 'exam_attempts'] as const) {
  const { data, error } = await anon.from(table).select('*').limit(5)
  const blocked = !!error || (data?.length ?? 0) === 0
  check(blocked, `anon → ${table.padEnd(17)}`, error ? `lỗi: ${error.code}` : `${data?.length ?? 0} dòng`)
}

// ── Dọn ─────────────────────────────────────────────────────────────────────
// exam_attempts.exam_id là ON DELETE RESTRICT (cố ý: xoá đề mà mất điểm học
// sinh là không chấp nhận được), nên phải xoá attempt trước.
await admin.from('exam_attempts').delete().eq('id', attempt.id)
await admin.from('students').delete().eq('id', student.id)
await admin.from('exams').delete().eq('id', exam.id)
await admin.from('score_conversion').delete().eq('section', 'reading').eq('raw_correct', 100)
await admin.auth.admin.deleteUser(teacherId)

console.log(failed ? `\n✗ ${failed} phép thử FAIL` : '\n✓ toàn bộ phép thử RLS đúng')
process.exit(failed ? 1 : 0)
