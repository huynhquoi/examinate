import { useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { bookFilterParams, isFiltered, readBookFilter } from '@/features/vocab-books/book-filter-params'
import { LearnSessionSummary } from '@/features/vocab-books/components/learn-session-summary'
import { useBookLearnSession } from '@/features/vocab-books/use-book-learn-session'
import { vocabBookFile } from '@/features/vocab-books/vocab-books-api'
import type { NewBookWord } from '@/features/vocab-books/vocab-books-types'
import { FlashcardGrader } from '@/features/vocab/components/flashcard-grader'
import { FlashcardSessionFrame } from '@/features/vocab/components/flashcard-session-frame'
import { VocabDeckPickerDialog } from '@/features/vocab/components/vocab-deck-picker-dialog'
import { useVocabLayout } from '@/features/vocab/vocab-layout-context'

function BookLearnSession({ bookId, query }: { bookId: string; query: string }) {
  const session = useBookLearnSession(bookId, query)
  const { decks, reloadDecks } = useVocabLayout()
  const [picking, setPicking] = useState(false)
  // Fixed when the dialog opens, so a grade landing meanwhile cannot file the next word instead.
  const [target, setTarget] = useState<NewBookWord | null>(null)
  // Decks chosen during this session; the batch still carries the deck each word had when it was loaded.
  const [filed, setFiled] = useState<Record<string, string>>({})
  const { phase } = session
  useBreadcrumbLabel(session.batch?.bookName ?? null)

  const bookRoot = `/vocab/books/${bookId}`
  const bookPath = query === '' ? bookRoot : `${bookRoot}?${query}`
  const word = phase.kind === 'card' ? phase.card : null
  const deckOf = (w: NewBookWord | null) => (w === null ? null : (filed[w.id] ?? w.deckId))
  const deckId = deckOf(word)
  const deckName = decks.status === 'ready' ? (decks.summary.decks.find((d) => d.id === deckId)?.name ?? null) : null

  return (
    <FlashcardSessionFrame
      title={`Học từ mới · ${session.batch?.bookName ?? '…'}`}
      phase={phase}
      back={{ to: bookPath, label: 'Về sổ' }}
      onRetry={session.retry}
    >
      {phase.kind === 'empty' && (
        <div className="border-border text-muted-foreground space-y-2 rounded-xl border border-dashed p-8 text-center text-sm">
          <p>{query !== '' ? 'Không còn từ mới nào khớp bộ lọc.' : 'Bạn đã học hết sổ này.'}</p>
          <Link to={bookRoot} className="text-primary font-medium underline-offset-4 hover:underline">
            {query !== '' ? 'Về sổ và bỏ lọc' : 'Về sổ'}
          </Link>
        </div>
      )}
      {word !== null && (
        <FlashcardGrader
          card={{ ...word, meaning: word.detail.meaning, contextSentence: null }}
          flipped={session.flipped}
          sending={session.sending}
          error={session.rateError}
          onFlip={session.flip}
          onRate={session.rate}
          backExtra={
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {deckName !== null && <span className="text-muted-foreground text-sm">Trong bộ “{deckName}”</span>}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={session.sending}
                onClick={() => {
                  setTarget(word)
                  setPicking(true)
                }}
              >
                <FolderPlus />
                {deckName !== null ? 'Chuyển bộ' : 'Thêm vào bộ'}
              </Button>
            </div>
          }
        />
      )}
      {phase.kind === 'summary' && (
        <LearnSessionSummary
          learned={session.reviewed}
          tally={session.tally}
          next={phase.next}
          filtered={query !== ''}
          bookPath={bookPath}
          reviewPath={`/vocab/review?book=${bookId}`}
          onContinue={session.continueWith}
        />
      )}
      {target !== null && (
        <VocabDeckPickerDialog
          open={picking}
          title={`Thêm “${target.word}” vào bộ`}
          initialDeckId={deckOf(target)}
          confirmLabel="Thêm"
          onClose={() => setPicking(false)}
          onPick={async (picked) => {
            await vocabBookFile([target.id], picked)
            setFiled((prev) => ({ ...prev, [target.id]: picked }))
            reloadDecks()
          }}
        />
      )}
    </FlashcardSessionFrame>
  )
}

export function VocabBookLearnPage() {
  const { bookId = '' } = useParams()
  const [params] = useSearchParams()
  const filter = readBookFilter(params)
  // Normalised, so an unknown or empty parameter does not count as a filter.
  const query = isFiltered(filter) ? bookFilterParams(filter).toString() : ''
  return <BookLearnSession key={`${bookId}?${query}`} bookId={bookId} query={query} />
}
