import type { SupabaseClient } from '@supabase/supabase-js'

const SEED_TEACHER_EMAIL = 'gv@examinate.local'

export async function getTeacherId(admin: SupabaseClient): Promise<string> {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
  const id = data.users.find((u) => u.email === SEED_TEACHER_EMAIL)?.id ?? data.users[0]?.id
  if (!id) throw new Error('Không có tài khoản GV nào — chạy npm run db:reset')
  return id
}

export type BuiltExam = {
  examId: string
  byNo: Map<number, string>
  answerByNo: Map<number, string>
}

const readingAnswer = (i: number) => ['A', 'B', 'C', 'D'][i % 4]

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

export async function cleanupExam(admin: SupabaseClient, examId: string): Promise<void> {
  const { error } = await admin.from('exams').delete().eq('id', examId)
  if (error) console.warn(`  ⚠ dọn đề ${examId} thất bại: ${error.message}`)
}

// `token` is a signed-in user's access token, sent as Bearer.
export async function postFunction(url: string, body: unknown, token?: string) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    // Non-JSON body: caller inspects status/text.
  }
  return { status: res.status, text, json }
}
