import { useRef } from 'react'
import { cn } from '@/lib/utils'
import type { AnswerOption } from '../answer-storage'
import type { ClientQuestion } from '../exam-types'

const LABELS: { key: AnswerOption; field: keyof ClientQuestion }[] = [
  { key: 'A', field: 'option_a' },
  { key: 'B', field: 'option_b' },
  { key: 'C', field: 'option_c' },
  { key: 'D', field: 'option_d' },
]

type Props = {
  question: ClientQuestion
  selected: AnswerOption | undefined
  onSelect: (option: AnswerOption) => void
}

export function AnswerOptions({ question, selected, onSelect }: Props) {
  const available = LABELS.filter(({ key, field }) => {
    if (key === 'D') return question.option_d !== null || question.part === 1
    return question[field] !== null || question.part <= 2
  })

  const groupRef = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1
      : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1
      : 0
    if (step === 0) return

    const radios = groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    if (!radios || radios.length === 0) return

    const list = [...radios]
    const from = list.indexOf(document.activeElement as HTMLButtonElement)
    const next = from === -1 ? 0 : (from + step + list.length) % list.length

    e.preventDefault()
    list[next].focus()
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={`Đáp án câu ${question.question_no}`}
      onKeyDown={onKeyDown}
      className="space-y-2"
    >
      {available.map(({ key, field }) => {
        const text = question[field] as string | null
        const isSelected = selected === key

        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(key)}
            className={cn(
              'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
              'hover:bg-accent focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              isSelected
                ? 'border-primary bg-primary/5 ring-primary/30 ring-1'
                : 'border-border',
            )}
          >
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40 text-muted-foreground',
              )}
            >
              {key}
            </span>
            {text ? <span className="pt-0.5 text-sm leading-relaxed">{text}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
