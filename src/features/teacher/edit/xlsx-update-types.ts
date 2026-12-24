import type { ValidationIssue } from '../import/import-types'

export type TranscriptEffect = 'auto' | 'template-kept' | 'template-drift' | 'removed'

export type XlsxCounts = {
  questionText: number
  options: number
  correctAnswer: number
  passages: number
  explanation: { changed: number; cleared: number }
  transcript: { changed: number; cleared: number }
}

export type XlsxPreviewOk = {
  ok: true
  diffHash: string
  guard: { comparedCells: number; changedCells: number; ratio: number; limit: number; blocked: boolean }
  totals: { questions: number; groups: number }
  counts: XlsxCounts
  explanationExamples: { questionNo: number; before: string; after: string }[]
  contentChanges: { label: string; field: string; before: string; after: string }[]
  moreContentChanges: number
  answerChanges: { questionNo: number; before: string; after: string }[]
  transcriptChanges: { label: string; effect: TranscriptEffect; before: string; after: string }[]
  submittedAttempts: number
}

export type XlsxPreviewIssues = {
  ok: false
  stage: 'workbook' | 'structure'
  issueCount: number
  issues: ValidationIssue[]
  issuesText: string
}

export type XlsxPreview = XlsxPreviewOk | XlsxPreviewIssues

export type XlsxApplyResult = { ok: true; questionsUpdated: number; groupsUpdated: number }
