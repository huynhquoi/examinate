export type GroupRow = {
  excelRow: number
  groupKey: string
  part: number | null
  order: number | null
  audioFile: string | null
  imageFile: string | null
  passageCells: (string | null)[]
  transcript: string | null
}

export type QuestionRow = {
  excelRow: number
  groupKey: string
  questionNo: number | null
  questionText: string | null
  optA: string | null
  optB: string | null
  optC: string | null
  optD: string | null
  answer: string | null
  answerCheck: string | null
  explanation: string | null
}

export type ParsedWorkbook = {
  groups: GroupRow[]
  questions: QuestionRow[]
}

export type SheetName = 'Groups' | 'Questions' | '(tổng thể)'

export type ValidationIssue = {
  sheet: SheetName
  row: number | null
  message: string
}

export type ExamImportPayload = {
  title: string
  duration_listening: number
  duration_reading: number
  groups: {
    group_key: string
    part: number
    order_index: number
    image_url: string | null
    passages: string[]
    transcript: string | null
    audio_url: string | null
    audio_duration_seconds: number | null
  }[]
  questions: {
    group_key: string
    question_no: number
    part: number
    question_text: string | null
    option_a: string | null
    option_b: string | null
    option_c: string | null
    option_d: string | null
    correct_answer: string
    explanation: string | null
  }[]
}
