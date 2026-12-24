import type { GroupRow, QuestionRow, ValidationIssue } from '../../../scripts/lib/exam-import/exam-import-types.ts'

export type DbGroup = {
  id: string
  part: number
  order_index: number
  image_url: string | null
  passages: string[]
  transcript: string | null
  dictation_template: string | null
}

export type DbQuestion = {
  id: string
  group_id: string
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
}

export type DbExamContent = { groups: DbGroup[]; questions: DbQuestion[] }

export type GroupPair = { db: DbGroup; file: GroupRow; qFrom: number; qTo: number }
export type QuestionPair = { db: DbQuestion; file: QuestionRow }
export type MatchedPairs = { groups: GroupPair[]; questions: QuestionPair[] }

export type MatchResult = { ok: true; pairs: MatchedPairs } | { ok: false; issues: ValidationIssue[] }

export type QuestionWrite = {
  id: string
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
}

export type GroupWrite = { id: string; passages: string[]; transcript: string | null }

export type TranscriptEffect = 'auto' | 'template-kept' | 'template-drift' | 'removed'

export type Excerpts = { before: string; after: string }
export type ContentChange = { label: string; field: string } & Excerpts
export type AnswerChange = { questionNo: number; before: string; after: string }
export type TranscriptChange = { label: string; effect: TranscriptEffect } & Excerpts
export type ExplanationExample = { questionNo: number } & Excerpts

export type UpdateCounts = {
  questionText: number
  options: number
  correctAnswer: number
  explanation: { changed: number; cleared: number }
  passages: number
  transcript: { changed: number; cleared: number }
}

export type UpdatePlan = {
  groups: GroupWrite[]
  questions: QuestionWrite[]
  // Old DB values of the rows above, same order; they feed the diffHash.
  oldGroups: GroupWrite[]
  oldQuestions: QuestionWrite[]
  counts: UpdateCounts
  explanationExamples: ExplanationExample[]
  contentChanges: ContentChange[]
  answerChanges: AnswerChange[]
  transcriptChanges: TranscriptChange[]
}

export type WrongFileGuard = {
  comparedCells: number
  changedCells: number
  ratio: number
  limit: number
  blocked: boolean
}

export type XlsxPreview = {
  ok: true
  diffHash: string
  guard: WrongFileGuard
  totals: { questions: number; groups: number }
  counts: UpdateCounts
  explanationExamples: ExplanationExample[]
  contentChanges: ContentChange[]
  moreContentChanges: number
  answerChanges: AnswerChange[]
  transcriptChanges: TranscriptChange[]
  submittedAttempts: number
}
