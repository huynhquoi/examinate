import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Flashcard } from '@/features/vocab/components/flashcard'
import { ReviewRatingButtons } from '@/features/vocab/components/review-rating-buttons'
import { ReviewSessionSummary } from '@/features/vocab/components/review-session-summary'
import { useVocabReviewSession } from '@/features/vocab/use-vocab-review-session'
import { DECK_ALL, DECK_UNCATEGORIZED, type ReviewRating, type VocabDeckFilter } from '@/features/vocab/vocab-types'

// Keys belong to the focused control (speaker button, links, inputs); shortcuts only fire from the card or page.
const ownsKeys = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest('button, a, input, textarea, select, [role="button"]') !== null)

function VocabReviewSession({ deck }: { deck: VocabDeckFilter }) {
  const session = useVocabReviewSession(deck)
  const { phase, flipped, flip, rate } = session
  const onCard = phase.kind === 'card'

  useEffect(() => {
    if (!onCard) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || ownsKeys(e.target)) return
      if (!flipped && e.key === ' ') {
        e.preventDefault()
        flip()
      } else if (flipped && /^[1-4]$/.test(e.key)) {
        e.preventDefault()
        void rate(Number(e.key) as ReviewRating)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCard, flipped, flip, rate])

  const deckLabel =
    deck === DECK_ALL ? 'Tất cả' : deck === DECK_UNCATEGORIZED ? 'Chưa phân loại' : (session.deckName ?? '…')

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-xl font-bold">Ôn tập · {deckLabel}</h2>
        {phase.kind === 'card' && (
          <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
            {phase.position}/{phase.batchSize}
          </span>
        )}
      </div>

      {phase.kind === 'loading' && (
        <div className="flex justify-center p-10">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}

      {phase.kind === 'error' && (
        <div className="space-y-3">
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{phase.message}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={session.retry}>
              Thử lại
            </Button>
            <Button asChild variant="ghost">
              <Link to="/vocab">Về sổ từ</Link>
            </Button>
          </div>
        </div>
      )}

      {phase.kind === 'empty' && (
        <div className="border-border text-muted-foreground space-y-2 rounded-xl border border-dashed p-8 text-center text-sm">
          <p>Không có thẻ đến hạn.</p>
          <Link to="/vocab" className="text-primary font-medium underline-offset-4 hover:underline">
            Mở sổ từ
          </Link>
        </div>
      )}

      {phase.kind === 'card' && (
        <>
          <Flashcard card={phase.card} flipped={flipped} onFlip={flip} />
          {flipped && (
            <ReviewRatingButtons previews={phase.card.previews} disabled={session.sending} onRate={rate} />
          )}
          {session.rateError && (
            <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
              {session.rateError}
            </p>
          )}
        </>
      )}

      {phase.kind === 'summary' && (
        <ReviewSessionSummary
          reviewed={session.reviewed}
          tally={session.tally}
          next={phase.next}
          onContinue={session.continueWith}
        />
      )}
    </div>
  )
}

export function VocabReviewPage() {
  const [params] = useSearchParams()
  const deck = params.get('deck') || DECK_ALL
  // A new deck filter is a new session: remount instead of resetting state by hand.
  return <VocabReviewSession key={deck} deck={deck} />
}
