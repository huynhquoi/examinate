import type { SupabaseClient } from '@supabase/supabase-js'
import { PART_NUMBERS, PART_SPEC, TOTAL_QUESTIONS } from '../../src/lib/toeic-constants.ts'

export type FullExam = {
  examId: string
  byNo: Map<number, string>
  answerByNo: Map<number, string>
}

export const PART7_GROUP_SIZES = [2, 3, 4, 2, 3, 4, 5, 5, 4, 3, 2, 4, 5, 4, 4]

export async function buildFullExam(
  admin: SupabaseClient,
  teacherId: string,
  title: string,
): Promise<FullExam> {
  const answerByNo = new Map<number, string>()
  const groups: Record<string, unknown>[] = []
  const questions: Record<string, unknown>[] = []

  let keyCounter = 0
  const nextKey = () => `G${String(++keyCounter).padStart(3, '0')}`

  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    const sizes =
      part === 7 ? PART7_GROUP_SIZES : Array(spec.groups as number).fill(spec.perGroup as number)

    let questionNo = spec.from
    let orderIndex = 0

    for (const size of sizes) {
      const key = nextKey()
      groups.push({
        group_key: key,
        part,
        order_index: orderIndex,
        image_url: spec.needsImage ? `_fixtures/full-exam/p${part}-g${orderIndex}.png` : null,
        passages: [],
        transcript: spec.needsAudio ? `Transcript ${key}` : null,
        audio_url: spec.needsAudio ? `_fixtures/full-exam/p${part}-g${orderIndex}.mp3` : null,
        audio_duration_seconds: spec.needsAudio ? 8 : null,
      })
      orderIndex++

      for (let i = 0; i < size; i++) {
        const answer = ['A', 'B', 'C'][questionNo % 3]
        answerByNo.set(questionNo, answer)
        const hasText = part >= 3
        questions.push({
          group_key: key,
          question_no: questionNo,
          part,
          question_text: hasText ? `Câu ${questionNo}?` : null,
          option_a: hasText ? 'a' : null,
          option_b: hasText ? 'b' : null,
          option_c: hasText ? 'c' : null,
          option_d: hasText && spec.options === 4 ? 'd' : null,
          correct_answer: answer,
          explanation: `Giải thích câu ${questionNo}.`,
        })
        questionNo++
      }
    }
  }

  if (questions.length !== TOTAL_QUESTIONS) {
    throw new Error(`buildFullExam dựng ${questions.length} câu, kỳ vọng ${TOTAL_QUESTIONS}`)
  }

  const examId = crypto.randomUUID()
  const { error } = await admin.rpc('import_exam', {
    payload: {
      exam_id: examId,
      created_by: teacherId,
      title,
      duration_listening: 2700,
      duration_reading: 4500,
      groups,
      questions,
    },
  })
  if (error) throw new Error(`import_exam (full) thất bại: ${error.message}`)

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
