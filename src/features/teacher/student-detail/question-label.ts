export type QuestionLabel = 'repeated' | 'review' | 'wrong_once' | 'improved'

export const QUESTION_LABELS = {
  repeated: { text: 'Sai lặp lại', variant: 'destructive' },
  review: { text: 'Cần ôn tập', variant: 'reading' },
  wrong_once: { text: 'Đã trả lời sai', variant: 'muted' },
  improved: { text: 'Đã cải thiện', variant: 'success' },
} as const satisfies Record<QuestionLabel, { text: string; variant: string }>
