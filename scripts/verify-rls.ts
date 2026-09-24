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
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const DENIED_TABLES = [
  'questions',
  'question_groups',
  'practice_answers',
  'score_conversion',
] as const

const env = readLocalSupabaseEnv()
const anon = createClient(env.apiUrl, env.anonKey)
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

/**
 * Dọn theo NGĂN XẾP, chạy trong `finally` — finding M12.
 *
 * Bản trước dọn tuần tự ở CUỐI file: setup ném giữa đường (một insert lỗi, mạng
 * chập) là bỏ lại nguyên đống fixture. Tệ nhất là hàng `score_conversion` — bảng
 * đó CỐ Ý để rỗng (NEVER #9), nên một dòng sót lại làm phiên sau test chấm điểm
 * ra số sai mà tin là đúng.
 *
 * Ngăn xếp đảo chiều khi dọn: lượt luyện tập xoá trước đề, vì
 * `practice_attempts.exam_id` là `on delete restrict`.
 */
const cleanups: Array<() => PromiseLike<unknown>> = []

try {
  // ── Seed dữ liệu thật ────────────────────────────────────────────────────────
  const email = `gv-verify-${Date.now()}@examinate.local`
  const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
    email,
    password: 'verify-only-not-a-real-account',
    email_confirm: true,
  })
  if (userErr) throw new Error(`Không tạo được user GV test: ${userErr.message}`)
  const teacherId = userRes.user.id
  cleanups.push(() => admin.auth.admin.deleteUser(teacherId))

  const { data: exam } = await admin
    .from('exams')
    .insert({ title: 'Đề verify RLS', created_by: teacherId })
    .select('id')
    .single()
  if (!exam) throw new Error('Không insert được exam')
  cleanups.push(() => admin.from('exams').delete().eq('id', exam.id))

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

  // Chuỗi student → practice_attempt → practice_answer, để phép thử
  // "service_role đọc được" trên practice_answers có ý nghĩa. Bảng rỗng thì phép
  // thử đó vô giá trị.
  const { data: student } = await admin
    .from('students')
    .insert({ full_name: 'HS verify RLS', created_by: teacherId })
    .select('id')
    .single()
  if (!student) throw new Error('Không insert được student')
  cleanups.push(() => admin.from('students').delete().eq('id', student.id))

  const { data: attempt } = await admin
    .from('practice_attempts')
    .insert({ exam_id: exam.id, student_id: student.id, scope: 'full' })
    .select('id')
    .single()
  if (!attempt) throw new Error('Không insert được practice_attempt')
  cleanups.push(() => admin.from('practice_attempts').delete().eq('id', attempt.id))

  const { error: aErr } = await admin
    .from('practice_answers')
    .insert({ attempt_id: attempt.id, question_id: question.id, selected: 'B', is_correct: true })
  if (aErr) throw new Error(`Không insert được practice_answer: ${aErr.message}`)

  // Cần MỘT dòng trong `score_conversion` để phép đối chứng "service_role đọc được"
  // có thứ để đọc. Nhưng bảng có thể ĐANG MANG SỐ THẬT (GV đã nạp) — khi đó insert
  // đụng PK, và cái `cleanups` vô điều kiện bên dưới sẽ xoá mất một dòng thật.
  // Chỉ dựng dòng tạm khi bảng CHƯA có nó, và chỉ dọn đúng dòng mình dựng.
  const { data: rowExists } = await admin
    .from('score_conversion')
    .select('section')
    .eq('section', 'reading')
    .eq('raw_correct', 100)
    .maybeSingle()
  if (!rowExists) {
    await admin
      .from('score_conversion')
      .insert({ section: 'reading', raw_correct: 100, scaled: 495 })
    cleanups.push(() =>
      admin.from('score_conversion').delete().eq('section', 'reading').eq('raw_correct', 100),
    )
  }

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
    const { error } = await anon.from('practice_answers').insert({
      attempt_id: attempt.id,
      question_id: question.id,
      selected: 'A',
      is_correct: false,
    })
    check(!!error, 'anon insert practice_answers', error ? `lỗi: ${error.code}` : 'GHI ĐƯỢC!')
  }
  {
    // Sửa đáp án của người khác — thử bằng UPDATE thay vì INSERT.
    const { error } = await anon
      .from('practice_answers')
      .update({ selected: 'A' })
      .eq('attempt_id', attempt.id)
    check(!!error, 'anon update practice_answers', error ? `lỗi: ${error.code}` : 'SỬA ĐƯỢC!')
  }

  console.log('\n══ anon với bảng GV: bị chặn khi chưa đăng nhập ══')
  for (const table of ['exams', 'students'] as const) {
    const { data, error } = await anon.from(table).select('*').limit(5)
    const blocked = !!error || (data?.length ?? 0) === 0
    check(blocked, `anon → ${table.padEnd(17)}`, error ? `lỗi: ${error.code}` : `${data?.length ?? 0} dòng`)
  }

  // ── anon với tags/exam_tags: KHÔNG grant nào cả (phase 02, migration 20260925090000) ──
  // Khác `exams`/`students` (GV đọc được sau đăng nhập) — `anon` phải bị chặn cả
  // đọc lẫn ghi, không có ngoại lệ nào (metadata không nhạy cảm nhưng vẫn không
  // grant `anon`, xem Security Considerations phase 02).
  console.log('\n══ anon với tags/exam_tags: PHẢI bị chặn cả đọc lẫn ghi ══')
  for (const table of ['tags', 'exam_tags'] as const) {
    const { data, error } = await anon.from(table).select('*').limit(5)
    const blocked = !!error || (data?.length ?? 0) === 0
    check(blocked, `anon → ${table.padEnd(17)} SELECT`, error ? `lỗi: ${error.code}` : `${data?.length ?? 0} dòng`)
  }
  {
    const { error } = await anon.from('tags').insert({ name: 'anon không được tạo tag này' })
    check(!!error, 'anon insert tags', error ? `lỗi: ${error.code}` : 'GHI ĐƯỢC!')
  }
  {
    const { error } = await anon
      .from('exam_tags')
      .insert({ exam_id: exam.id, tag_id: crypto.randomUUID() })
    check(!!error, 'anon insert exam_tags', error ? `lỗi: ${error.code}` : 'GHI ĐƯỢC!')
  }

} finally {
  for (const undo of cleanups.reverse()) {
    // KHÔNG throw: dọn thất bại không được che mất lỗi thật của bài test. Nhưng
    // im lặng thì rác đọng lại — nên nói ra.
    try {
      const result = (await undo()) as { error?: { message: string } | null }
      if (result?.error) console.warn(`  ⚠ dọn thất bại: ${result.error.message}`)
    } catch (err) {
      console.warn(`  ⚠ dọn thất bại: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('toàn bộ phép thử RLS đúng'))
