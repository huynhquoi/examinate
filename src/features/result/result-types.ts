export type PartBreakdown = {
  part: number
  total: number
  correct: number
}

export type ResultScore = {
  rawListening: number | null
  rawReading: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

export type ReviewGroup = {
  id: string
  part: number
  order_index: number
  image_path: string | null
  passages: string[]
  transcript: string | null
  audio_path: string | null
  audio_duration_seconds: number | null
}

export type ReviewQuestion = {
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
  selected: string | null
  isCorrect: boolean | null
}

