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

/** Email của GV chính trong `seed.sql`. Fixture phải neo vào đây, không phải vào
 *  "user đầu tiên": local có nhiều tài khoản test, và thứ tự `listUsers` trả về
 *  không phải hợp đồng ta kiểm soát — một suite chấm điểm dựng đề cho GV này rồi
 *  đọc lại bằng GV kia là loại lỗi mất buổi để tìm. */
const SEED_TEACHER_EMAIL = 'gv@examinate.local'

/** GV chính — `seed.sql` tạo sẵn sau `npm run db:reset`. */
export async function getTeacherId(admin: SupabaseClient): Promise<string> {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
  const id = data.users.find((u) => u.email === SEED_TEACHER_EMAIL)?.id ?? data.users[0]?.id
  if (!id) throw new Error('Không có tài khoản GV nào — chạy npm run db:reset')
  return id
}

export type BuiltExam = {
  examId: string
  /** `question_no` → `question_id`. */
  byNo: Map<number, string>
  /** `question_no` → đáp án đúng, để test chấm điểm tính được raw kỳ vọng. */
  answerByNo: Map<number, string>
}

/** Đáp án đúng của câu Part 5 thứ `i` (0-based). Xoay vòng cho dễ đoán. */
const readingAnswer = (i: number) => ['A', 'B', 'C', 'D'][i % 4]

/**
 * Đề tối thiểu: `readingCount` câu Part 5 + 1 câu Part 2.
 *
 * Có Part 2 để test được luật "Part 2 chỉ A/B/C, `opt_d` NULL" (§3) mà không phải
 * dựng đề thứ hai.
 *
 * `readingCount` mặc định 2 (đủ cho suite sync-answers). Suite chấm điểm cần nhiều
 * hơn: với 2 câu thì raw tối đa là 2, mà `raw × 5 = 10` quá gần giá trị tra bảng
 * nên phép thử phủ định NEVER #9 mất sức thuyết phục. Part 5 chiếm dải 101–130 nên
 * tối đa 30.
 */
export async function buildExam(
  admin: SupabaseClient,
  teacherId: string,
  title: string,
  readingCount = 2,
): Promise<BuiltExam> {
  if (readingCount < 1 || readingCount > 30) {
    throw new Error(`readingCount phải trong 1..30 (dải Part 5), nhận ${readingCount}`)
  }

  const answerByNo = new Map<number, string>()
  const readingQuestions = Array.from({ length: readingCount }, (_, i) => {
    const questionNo = 101 + i
    const answer = readingAnswer(i)
    answerByNo.set(questionNo, answer)
    return {
      group_key: 'G1', question_no: questionNo, part: 5,
      question_text: `Câu Part 5 số ${questionNo}.`,
      option_a: 'a', option_b: 'b', option_c: 'c', option_d: 'd',
      correct_answer: answer, explanation: null,
    }
  })
  answerByNo.set(7, 'A')

  const examId = crypto.randomUUID()
  const { error } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title,
      duration_listening: 2700,
      duration_reading: 4500,
      groups: [
        { group_key: 'G1', part: 5, order_index: 0, image_url: null, passages: [], transcript: null },
        { group_key: 'G2', part: 2, order_index: 0, image_url: null, passages: [], transcript: null },
      ],
      questions: [
        ...readingQuestions,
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

  return {
    examId,
    byNo: new Map((qs ?? []).map((q) => [q.question_no, q.id])),
    answerByNo,
  }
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

/**
 * `attempt_answers` xoá theo cascade của `exam_attempts`.
 *
 * Phải hạ `status` trước: trigger `protect_submitted_attempt` chặn xoá bài đã nộp,
 * và nó chặn CẢ `service_role` (đó là mục đích — xem migration). Nhiều suite kết
 * thúc với attempt ở `submitted`, nên nếu xoá thẳng thì fixture để lại rác âm thầm
 * — `.delete()` của supabase-js không throw. Phải khai ý định tường minh, đúng như
 * `hint` của trigger nói.
 */
export async function cleanupAttempt(admin: SupabaseClient, a: BuiltAttempt): Promise<void> {
  await admin.from('exam_attempts').update({ status: 'expired' }).eq('id', a.attemptId)
  const { error } = await admin.from('exam_attempts').delete().eq('id', a.attemptId)
  // Không throw: cleanup thường nằm trong `finally`, throw ở đây che mất lỗi thật
  // của bài test. Nhưng im lặng thì rác đọng lại trên DB remote.
  if (error) console.warn(`  ⚠ dọn attempt ${a.attemptId} thất bại: ${error.message}`)
  await admin.from('students').delete().eq('id', a.studentId)
}

/**
 * Xoá đề. Phải dọn `exam_links` TRƯỚC.
 *
 * `exam_links.exam_id` là `on delete restrict`, và `.delete()` của supabase-js KHÔNG
 * throw — nó trả `error` mà chỗ này cố ý bỏ qua (cleanup thường nằm trong `finally`,
 * throw ở đó che mất lỗi thật của bài test). Nghĩa là một suite tạo link rồi gọi hàm
 * này sẽ để lại NGUYÊN cả đề trên DB mà không một dòng nào báo. Cùng loại lỗi với
 * `cleanupAttempt` và trigger `protect_submitted_attempt` (HANDOFF §4.34).
 */
export async function cleanupExam(admin: SupabaseClient, examId: string): Promise<void> {
  await admin.from('exam_links').delete().eq('exam_id', examId)
  const { error } = await admin.from('exams').delete().eq('id', examId)
  if (error) console.warn(`  ⚠ dọn đề ${examId} thất bại: ${error.message}`)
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
