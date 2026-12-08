export type ParsedGroup = {
  excelRow: number
  groupKey: string
  part: number | null
  order: number | null
  audioFile: string | null
  imageFile: string | null
  passageCells: (string | null)[]
  transcript: string | null
}

export type ParsedQuestion = {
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

export type ValidationIssue = {
  sheet: 'Groups' | 'Questions' | '(tổng thể)'
  row: number | null
  message: string
}

export type PartSummary = {
  part: number
  groups: number
  questions: number
  audioFiles: number
}

export type ImportSummary = {
  totalGroups: number
  totalQuestions: number
  parts: PartSummary[]
}

export type ImportReadResult = {
  ok: boolean
  summary: ImportSummary
  mediaFiles: string[]
  missingMedia: string[]
  issueCount: number
  issues: ValidationIssue[]
  issuesText: string
  groups?: ParsedGroup[]
  questions?: ParsedQuestion[]
}
