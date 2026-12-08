export type EditableQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
}

export type EditableGroup = {
  id: string
  part: number
  order_index: number
  audio_url: string | null
  audio_duration_seconds: number | null
  image_url: string | null
  audio_path: string | null
  image_path: string | null
  passages: string[]
  transcript: string | null
  dictation_template: string | null
  questions: EditableQuestion[]
}

export type EditableExam = {
  id: string
  title: string
  is_disabled: boolean
  duration_listening: number
  duration_reading: number
}

export type ExamEditPayload = {
  exam: EditableExam
  groups: EditableGroup[]
}

export type SaveGroupResult = {
  ok: true
}

export type MediaUpload = { name: string; path: string; token: string }
