import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { createUserWithRole, signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const DENIED_TABLES = [
  'questions',
  'question_groups',
  'practice_answers',
  'score_conversion',
  'vocab_cards',
  'vocab_decks',
  'study_sessions',
  'study_answers',
  'study_checks',
  'vocab_review_events',
  'vocab_books',
  'vocab_book_words',
  'assignments',
  'notifications',
] as const

const env = readLocalSupabaseEnv()
const anon = createClient(env.apiUrl, env.anonKey)
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const cleanups: Array<() => PromiseLike<unknown>> = []

try {
  const teacher = await createUserWithRole(admin, 'admin', { label: 'gv-verify' })
  const teacherId = teacher.id
  cleanups.push(teacher.cleanup)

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

  const { data: deck, error: deckErr } = await admin
    .from('vocab_decks')
    .insert({ student_id: student.id, name: 'Bộ verify RLS' })
    .select('id')
    .single()
  if (deckErr || !deck) throw new Error(`Không insert được vocab_deck: ${deckErr?.message}`)
  const { error: cardErr } = await admin
    .from('vocab_cards')
    .insert({ student_id: student.id, deck_id: deck.id, word: 'verify', source_kind: 'manual' })
  if (cardErr) throw new Error(`Không insert được vocab_card: ${cardErr.message}`)

  const { data: studySession, error: sessErr } = await admin
    .from('study_sessions')
    .insert({ student_id: student.id, exam_id: exam.id, parts: [5], total_count: 1, done_count: 1, correct_count: 1 })
    .select('id')
    .single()
  if (sessErr || !studySession) throw new Error(`Không insert được study_session: ${sessErr?.message}`)
  const { error: studyAnsErr } = await admin
    .from('study_answers')
    .insert({ student_id: student.id, question_id: question.id, selected: 'B', is_correct: true })
  if (studyAnsErr) throw new Error(`Không insert được study_answer: ${studyAnsErr.message}`)
  const { error: studyCheckErr } = await admin.from('study_checks').insert({
    student_id: student.id, session_id: studySession.id, exam_id: exam.id, group_id: group.id,
    part: 5, question_count: 1, correct_count: 1, seconds: 5,
  })
  if (studyCheckErr) throw new Error(`Không insert được study_check: ${studyCheckErr.message}`)

  const { error: reviewEvtErr } = await admin
    .from('vocab_review_events')
    .insert({ student_id: student.id })
  if (reviewEvtErr) throw new Error(`Không insert được vocab_review_event: ${reviewEvtErr.message}`)

  const { data: book, error: bookErr } = await admin
    .from('vocab_books')
    .insert({ name: `Sổ verify RLS ${crypto.randomUUID()}` })
    .select('id')
    .single()
  if (bookErr || !book) throw new Error(`Không insert được vocab_book: ${bookErr?.message}`)
  cleanups.push(() => admin.from('vocab_books').delete().eq('id', book.id))
  const { error: wordErr } = await admin
    .from('vocab_book_words')
    .insert({ book_id: book.id, position: 1, word: 'verify', meaning: 'kiểm tra' })
  if (wordErr) throw new Error(`Không insert được vocab_book_word: ${wordErr.message}`)

  const { data: klass, error: classErr } = await admin
    .from('classes').insert({ name: 'Lớp verify RLS', teacher_id: teacherId }).select('id').single()
  if (classErr || !klass) throw new Error(`Không insert được class: ${classErr?.message}`)
  cleanups.push(() => admin.from('classes').delete().eq('id', klass.id))
  const { client: teacherClient } = await signInAs(env, teacher)
  const { error: assignErr } = await teacherClient.rpc('assignment_create', {
    p_class_id: klass.id, p_kind: 'exam', p_target_id: exam.id, p_parts: null, p_new_words: null,
    p_due_at: new Date(Date.now() + 3_600_000).toISOString(),
  })
  if (assignErr) throw new Error(`Không giao được bài: ${assignErr.message}`)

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

  console.log(`\n══ anon PHẢI bị chặn trên ${DENIED_TABLES.length} bảng cấm ══`)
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
    const { error } = await anon
      .from('practice_answers')
      .update({ selected: 'A' })
      .eq('attempt_id', attempt.id)
    check(!!error, 'anon update practice_answers', error ? `lỗi: ${error.code}` : 'SỬA ĐƯỢC!')
  }

  console.log('\n══ anon với bảng GV: bị chặn khi chưa đăng nhập ══')
  for (const table of ['exams', 'students', 'profiles'] as const) {
    const { data, error } = await anon.from(table).select('*').limit(5)
    const blocked = !!error || (data?.length ?? 0) === 0
    check(blocked, `anon → ${table.padEnd(17)}`, error ? `lỗi: ${error.code}` : `${data?.length ?? 0} dòng`)
  }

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
