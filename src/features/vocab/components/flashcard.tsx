import { useEffect, useRef } from 'react'
import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { highlightWord } from '../highlight-word'
import { canSpeak, speakWord } from '../speak-word'
import type { DueCard } from '../vocab-types'

type Props = { card: DueCard; flipped: boolean; onFlip: () => void }

export function Flashcard({ card, flipped, onFlip }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  // Flipping or advancing unmounts the focused button; keep focus on the card so keys and screen readers follow.
  useEffect(() => rootRef.current?.focus({ preventScroll: true }), [card.id, flipped])

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="group"
      aria-label={flipped ? `Mặt sau thẻ “${card.word}”` : `Thẻ “${card.word}”`}
      className="border-border bg-card flex min-h-64 flex-col items-center justify-center gap-5 rounded-xl border-[1.5px] p-6 text-center outline-none"
    >
      <div className="flex max-w-full items-center gap-1">
        <p lang="en" className="min-w-0 text-3xl font-bold break-words">
          {card.word}
        </p>
        {canSpeak() && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Phát âm “${card.word}”`}
            onClick={() => speakWord(card.word)}
          >
            <Volume2 className="size-5" aria-hidden />
          </Button>
        )}
      </div>

      {flipped ? (
        <div className="w-full space-y-3">
          <p className={card.meaning ? 'text-lg' : 'text-muted-foreground text-lg italic'}>
            {card.meaning ?? 'Chưa có nghĩa'}
          </p>
          {card.contextSentence && (
            <p lang="en" className="text-muted-foreground text-sm leading-relaxed">
              {highlightWord(card.contextSentence, card.word).map((part, i) =>
                part.match ? (
                  <strong key={i} className="text-foreground">
                    {part.text}
                  </strong>
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )}
            </p>
          )}
        </div>
      ) : (
        <Button type="button" onClick={onFlip}>
          Lật thẻ
          <kbd className="hidden text-xs opacity-70 pointer-fine:inline">Space</kbd>
        </Button>
      )}
    </div>
  )
}
