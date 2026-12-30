import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

const SAFE_QUESTION_COLUMNS =
  'id, group_id, part, question_no, question_text, option_a, option_b, option_c, option_d'

const SAFE_GROUP_COLUMNS =
  'id, part, order_index, image_url, passages, audio_url, audio_duration_seconds'

export const REVIEW_QUESTION_COLUMNS =
  'id, group_id, part, question_no, question_text, ' +
  'option_a, option_b, option_c, option_d, correct_answer, explanation'

export const REVIEW_GROUP_COLUMNS =
  'id, part, order_index, image_url, passages, transcript, audio_url, audio_duration_seconds'

export type ClientQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
}

export type ClientGroup = {
  id: string
  part: number
  order_index: number
  image_url: string | null
  passages: string[]
  audio_url: string | null
  audio_duration_seconds: number | null
}

export type ClientExam = {
  id: string
  title: string
  duration_listening: number
  duration_reading: number
}

export type ExamForClient = {
  exam: ClientExam
  groups: ClientGroup[]
  questions: ClientQuestion[]
}

export async function fetchExamForClient(
  supabase: SupabaseClient,
  examId: string,
): Promise<ExamForClient> {
  const [examRes, groupsRes, questionsRes] = await Promise.all([
    supabase
      .from('exams')
      .select('id, title, duration_listening, duration_reading')
      .eq('id', examId)
      .single(),
    supabase
      .from('question_groups')
      .select(SAFE_GROUP_COLUMNS)
      .eq('exam_id', examId)
      .order('part')
      .order('order_index'),
    supabase
      .from('questions')
      .select(SAFE_QUESTION_COLUMNS)
      .eq('exam_id', examId)
      .order('question_no'),
  ])

  for (const [what, res] of [
    ['exam', examRes],
    ['question_groups', groupsRes],
    ['questions', questionsRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  return {
    exam: examRes.data as ClientExam,
    groups: (groupsRes.data ?? []) as ClientGroup[],
    questions: (questionsRes.data ?? []) as ClientQuestion[],
  }
}

export type ReviewQuestion = ClientQuestion & {
  correct_answer: string
  explanation: string | null
}

export type ReviewGroup = ClientGroup & {
  transcript: string | null
}

export type ExamForReview = {
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

export async function fetchExamForReview(
  supabase: SupabaseClient,
  examId: string,
): Promise<ExamForReview> {
  const [groupsRes, questionsRes] = await Promise.all([
    supabase
      .from('question_groups')
      .select(REVIEW_GROUP_COLUMNS)
      .eq('exam_id', examId)
      .order('part')
      .order('order_index'),
    supabase
      .from('questions')
      .select(REVIEW_QUESTION_COLUMNS)
      .eq('exam_id', examId)
      .order('question_no'),
  ])

  for (const [what, res] of [
    ['question_groups (review)', groupsRes],
    ['questions (review)', questionsRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  return {
    groups: (groupsRes.data ?? []) as ReviewGroup[],
    questions: (questionsRes.data ?? []) as unknown as ReviewQuestion[],
  }
}
