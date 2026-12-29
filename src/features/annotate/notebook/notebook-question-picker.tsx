import { cn } from '@/lib/utils'

type Props = {
  questions: Array<{ id: string; question_no: number }>
  selectedId: string
  hasNote: (questionId: string) => boolean
  onSelect: (questionId: string) => void
}

export function NotebookQuestionPicker({ questions, selectedId, hasNote, onSelect }: Props) {
  return (
    <div role="group" aria-label="Chọn câu" className="flex flex-wrap gap-1.5">
      {questions.map((q) => (
        <button
          key={q.id}
          type="button"
          aria-pressed={q.id === selectedId}
          aria-label={`Câu ${q.question_no}${hasNote(q.id) ? ', đã có ghi chú' : ''}`}
          onClick={() => onSelect(q.id)}
          className={cn(
            'border-border hover:bg-accent focus-visible:ring-ring/60 flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold tabular-nums focus-visible:ring-2 focus-visible:outline-none pointer-coarse:min-h-11',
            q.id === selectedId && 'border-primary bg-primary-soft text-primary-soft-foreground hover:bg-primary-soft',
          )}
        >
          Câu {q.question_no}
          {hasNote(q.id) && <span className="bg-primary size-1.5 rounded-full" />}
        </button>
      ))}
    </div>
  )
}
