import { Link, useSearchParams } from 'react-router-dom'
import { FlashcardGrader } from '@/features/vocab/components/flashcard-grader'
import { FlashcardSessionFrame } from '@/features/vocab/components/flashcard-session-frame'
import { ReviewSessionSummary } from '@/features/vocab/components/review-session-summary'
import { useVocabReviewSession } from '@/features/vocab/use-vocab-review-session'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabDeckFilter } from '@/features/vocab/vocab-types'

function VocabReviewSession({ deck, bookId }: { deck: VocabDeckFilter; bookId: string | null }) {
  const session = useVocabReviewSession(deck, bookId)
  const { phase } = session

  const source =
    bookId !== null
      ? (session.batch?.bookName ?? '…')
      : deck === DECK_ALL
        ? 'Tất cả'
        : deck === DECK_UNCATEGORIZED
          ? 'Chưa phân loại'
          : (session.batch?.deckName ?? '…')
  const back = bookId !== null ? { to: `/vocab/books/${bookId}`, label: 'Về sổ' } : { to: '/vocab', label: 'Về sổ từ' }

  return (
    <FlashcardSessionFrame title={`Ôn tập · ${source}`} phase={phase} back={back} onRetry={session.retry}>
      {phase.kind === 'empty' && (
        <div className="border-border text-muted-foreground space-y-2 rounded-xl border border-dashed p-8 text-center text-sm">
          <p>Không có thẻ đến hạn.</p>
          <Link to={back.to} className="text-primary font-medium underline-offset-4 hover:underline">
            {bookId !== null ? 'Về sổ' : 'Mở sổ từ'}
          </Link>
        </div>
      )}
      {phase.kind === 'card' && (
        <FlashcardGrader
          card={phase.card}
          flipped={session.flipped}
          sending={session.sending}
          error={session.rateError}
          onFlip={session.flip}
          onRate={session.rate}
        />
      )}
      {phase.kind === 'summary' && (
        <ReviewSessionSummary
          reviewed={session.reviewed}
          tally={session.tally}
          next={phase.next}
          back={back}
          onContinue={session.continueWith}
        />
      )}
    </FlashcardSessionFrame>
  )
}

export function VocabReviewPage() {
  const [params] = useSearchParams()
  const bookId = params.get('book') || null
  const deck = params.get('deck') || DECK_ALL
  // A new deck or book is a new session: remount instead of resetting state by hand.
  return <VocabReviewSession key={bookId ?? deck} deck={deck} bookId={bookId} />
}
