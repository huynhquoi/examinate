import { useMemo } from 'react'
import { parseMarkedText } from '@/lib/dictation/marked-text'
import { cn } from '@/lib/utils'

type Props = {
  markedText: string
  answers: Record<number, string>
  onAnswerChange?: (index: number, value: string) => void
  correctByIndex?: Record<number, boolean>
}

export function ClozeTranscript({ markedText, answers, onAnswerChange, correctByIndex }: Props) {
  const tokens = useMemo(() => parseMarkedText(markedText), [markedText])
  const blankCount = useMemo(() => tokens.filter((t) => t.kind === 'blank').length, [tokens])
  const isResult = correctByIndex !== undefined

  if (blankCount === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Đoạn này quá ngắn, không đục được từ nào để luyện.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {!isResult && <p className="text-muted-foreground text-xs">Đã đục {blankCount} từ.</p>}

      <p className="leading-8 whitespace-pre-wrap pointer-coarse:leading-[3rem]">
        {tokens.map((token, i) => {
          if (token.kind === 'text') return <span key={i}>{token.text}</span>

          const value = answers[token.index] ?? ''
          const isCorrect = isResult && correctByIndex[token.index] === true

          // Selectable text (not a readonly input) so the word can be saved to the vocab notebook.
          if (isCorrect) {
            return (
              <span
                key={i}
                className="border-success-soft-border bg-success-soft text-success-soft-foreground rounded border px-1 py-0.5 text-sm pointer-coarse:text-base"
              >
                {token.word}
              </span>
            )
          }

          return (
            <span key={i} className="inline-flex flex-col items-start align-baseline">
              <input
                type="text"
                value={value}
                readOnly={isResult}
                onChange={(e) => onAnswerChange?.(token.index, e.target.value)}
                aria-label={`Ô trống ${token.index + 1}`}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className={cn(
                  'w-28 rounded border bg-card dark:bg-background px-1 py-0.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-base',
                  !isResult && 'border-border',
                  isResult && 'border-destructive/40 bg-destructive/10 text-destructive',
                )}
              />
              {isResult && <span className="text-destructive text-sm">{token.word}</span>}
            </span>
          )
        })}
      </p>
    </div>
  )
}
