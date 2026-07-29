/**
 * Fixture dùng chung cho các suite chạm DB thật: dựng đề + attempt, rồi dọn.
 *
 * Tách ra khỏi `verify-sync-answers.ts` vì hai lý do: file đó vượt ngưỡng 200 dòng,
 * và phase 06 (chấm điểm) cần đúng bộ fixture này — muốn test `grade_attempt` thì
 * phải có một đề và một attempt có đáp án.
 *
 * Mọi hàm ở đây dùng `service_role`, nên chỉ chạy được từ script local. KHÔNG
 * import từ `src/`.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

/** Tài khoản GV đầu tiên — seed.sql tạo sẵn sau `npm run db:reset`. */
export async function getTeacherId(admin: SupabaseClient): Promise<string> {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 })
  const id = data.users[0]?.id
  if (!id) throw new Error('Không có tài khoản GV nào — chạy npm run db:reset')
  return id
}

export type BuiltExam = {
  examId: string
  /** `question_no` → `question_id`. */
  byNo: Map<number, string>
}

/**
 * Đề tối thiểu: 2 câu Part 5 + 1 câu Part 2.
 *
 * Có Part 2 để test được luật "Part 2 chỉ A/B/C, `opt_d` NULL" (§3) mà không phải
 * dựng đề thứ hai.
 */
export async function buildExam(
  admin: SupabaseClient,
  teacherId: string,
  title: string,
): Promise<BuiltExam> {
  const examId = crypto.randomUUID()
  const { error } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title,
      duration_listening: 2700,
      duration_reading: 4500,
      audio_parts: [],
      groups: [
        { group_key: 'G1', part: 5, order_index: 0, image_url: null, passages: [], transcript: null },
        { group_key: 'G2', part: 2, order_index: 0, image_url: null, passages: [], transcript: null },
      ],
      questions: [
        {
          group_key: 'G1', question_no: 101, part: 5,
          question_text: 'Câu Part 5.',
          option_a: 'a', option_b: 'b', option_c: 'c', option_d: 'd',
          correct_answer: 'B', explanation: null,
        },
        {
          group_key: 'G1', question_no: 102, part: 5,
          question_text: 'Câu Part 5 thứ hai.',
          option_a: 'a', option_b: 'b', option_c: 'c', option_d: 'd',
          correct_answer: 'C', explanation: null,
        },
        // Part 2: chỉ A/B/C, opt_d NULL (§3).
        {
          group_key: 'G2', question_no: 7, part: 2,
          question_text: 'Mark your answer on your answer sheet.',
          option_a: null, option_b: null, option_c: null, option_d: null,
          correct_answer: 'A', explanation: null,
        },
      ],
    },
  })
  if (error) throw new Error(`import_exam thất bại: ${error.message}`)
  await admin.from('exams').update({ is_published: true }).eq('id', examId)

  const { data: qs } = await admin
    .from('questions')
    .select('id, question_no')
    .eq('exam_id', examId)
    .order('question_no')

  return { examId, byNo: new Map((qs ?? []).map((q) => [q.question_no, q.id])) }
}

export type BuiltAttempt = { token: string; attemptId: string; studentId: string }

/**
 * Attempt đang làm bài Reading.
 *
 * `readingStartedSecondsAgo` đẩy mốc bắt đầu về quá khứ để giả lập quá deadline —
 * Reading dài 4500s, nên truyền 5000 là đã hết giờ.
 */
export async function buildAttempt(
  admin: SupabaseClient,
  teacherId: string,
  examId: string,
  readingStartedSecondsAgo = 60,
): Promise<BuiltAttempt> {
  const { data: student } = await admin
    .from('students')
    .insert({ full_name: 'HS fixture test', created_by: teacherId })
    .select('id')
    .single()

  const token = crypto.randomUUID()
  await admin.from('exam_attempts').insert({
    exam_id: examId,
    student_id: student!.id,
    token,
    status: 'in_progress',
    reading_started_at: new Date(Date.now() - readingStartedSecondsAgo * 1000).toISOString(),
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  })

  const { data: attempt } = await admin
    .from('exam_attempts')
    .select('id')
    .eq('token', token)
    .single()

  return { token, attemptId: attempt!.id, studentId: student!.id }
}

/** Đáp án đã lưu của một attempt. */
export async function readAnswerRows(admin: SupabaseClient, attemptId: string) {
  const { data } = await admin
    .from('attempt_answers')
    .select('question_id, selected, answered_at, server_synced_at, is_correct')
    .eq('attempt_id', attemptId)
  return data ?? []
}

/** `attempt_answers` xoá theo cascade của `exam_attempts`. */
export async function cleanupAttempt(admin: SupabaseClient, a: BuiltAttempt): Promise<void> {
  await admin.from('exam_attempts').delete().eq('id', a.attemptId)
  await admin.from('students').delete().eq('id', a.studentId)
}

export async function cleanupExam(admin: SupabaseClient, examId: string): Promise<void> {
  await admin.from('exams').delete().eq('id', examId)
}

/** POST tới một Edge Function, trả cả text thô để grep bí mật. */
export async function postFunction(url: string, body: unknown, contentType = 'application/json') {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    /* để null — caller kiểm status */
  }
  return { status: res.status, text, json }
}
