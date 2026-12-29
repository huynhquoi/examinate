import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader2, Plus } from 'lucide-react'
import { NumericPagination } from '@/components/numeric-pagination'
import { Button } from '@/components/ui/button'
import { VocabBookCardDialogs, type BookCardAction } from '@/features/vocab/components/vocab-book-card-dialogs'
import { VocabCardFormDialog, type VocabCardFormMode } from '@/features/vocab/components/vocab-card-form-dialog'
import { VocabCardTable } from '@/features/vocab/components/vocab-card-table'
import { VocabConfirmDialog } from '@/features/vocab/components/vocab-confirm-dialog'
import { VocabDeckFormDialog, type VocabDeckFormMode } from '@/features/vocab/components/vocab-deck-form-dialog'
import { VocabDeckMobileActions } from '@/features/vocab/components/vocab-deck-mobile-actions'
import { VocabDeckSidebar } from '@/features/vocab/components/vocab-deck-sidebar'
import { VocabExamChip } from '@/features/vocab/components/vocab-exam-chip'
import { VocabExportButton } from '@/features/vocab/components/vocab-export-button'
import { VocabFiltersBar } from '@/features/vocab/components/vocab-filters-bar'
import { BookShortcutStrip } from '@/features/vocab-books/components/book-shortcuts'
import { useVocabBooks } from '@/features/vocab-books/use-vocab-books'
import { useVocabList } from '@/features/vocab/use-vocab-list'
import { vocabDeckDelete, vocabDelete } from '@/features/vocab/vocab-api'
import { rangeLabel } from '@/features/vocab/vocab-format'
import { useVocabLayout } from '@/features/vocab/vocab-layout-context'
import {
  DECK_ALL,
  DECK_UNCATEGORIZED,
  type VocabCard,
  type VocabDeck,
  type VocabSort,
  type VocabStatus,
} from '@/features/vocab/vocab-types'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUSES: readonly string[] = ['due', 'learning', 'remembered']
const SORTS: readonly string[] = ['due', 'recent', 'az']

type Confirm = { kind: 'card'; card: VocabCard } | { kind: 'deck'; deck: VocabDeck }
type ParamKey = 'deck' | 'q' | 'exam' | 'status' | 'sort' | 'page'

export function VocabPage() {
  const [params, setParams] = useSearchParams()
  const { decks, reloadDecks, reloadStats } = useVocabLayout()
  const summary = decks.status === 'ready' ? decks.summary : null
  // Shortcuts only: a failed load just hides them, the "Sổ có sẵn" tab reports the error.
  const { state: booksState, reload: reloadBooks } = useVocabBooks()
  const books = booksState.status === 'ready' ? booksState.books : []
  const rawDeck = params.get('deck') || DECK_ALL
  // A deck deleted elsewhere (stale URL) falls back to "Tất cả" once the deck list is known.
  const stale =
    summary !== null &&
    rawDeck !== DECK_ALL &&
    rawDeck !== DECK_UNCATEGORIZED &&
    !summary.decks.some((d) => d.id === rawDeck)
  const deck = stale ? DECK_ALL : rawDeck
  const q = params.get('q') ?? ''
  const rawExam = params.get('exam') ?? ''
  const examId = UUID_RE.test(rawExam) ? rawExam.toLowerCase() : null
  const rawStatus = params.get('status') ?? ''
  const status = STATUSES.includes(rawStatus) ? (rawStatus as VocabStatus) : null
  const rawSort = params.get('sort') ?? ''
  const sort = SORTS.includes(rawSort) ? (rawSort as VocabSort) : 'due'
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const filter = { deck, q, examId, status, sort }
  const list = useVocabList({ ...filter, page })
  const [cardForm, setCardForm] = useState<VocabCardFormMode | null>(null)
  const [deckForm, setDeckForm] = useState<VocabDeckFormMode | null>(null)
  // Kept after closing so the dialog text does not flip during its exit animation.
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [bookAction, setBookAction] = useState<BookCardAction | null>(null)
  const [bookActionOpen, setBookActionOpen] = useState(false)
  const askBookAction = (action: BookCardAction) => {
    setBookAction(action)
    setBookActionOpen(true)
  }
  const askConfirm = (c: Confirm) => {
    setConfirm(c)
    setConfirmOpen(true)
  }

  const setParam = useCallback(
    (key: ParamKey, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          const isDefault = value === '' || (key === 'deck' && value === DECK_ALL) || (key === 'sort' && value === 'due') || (key === 'page' && value === '1')
          if (isDefault) next.delete(key)
          else next.set(key, value)
          // Any filter change restarts from page 1.
          if (key !== 'page') next.delete('page')
          return next
        },
        // Typing must not stack one history entry per keystroke; switching filters may.
        { replace: key === 'q' || key === 'page' },
      ),
    [setParams],
  )
  const setQuery = useCallback((value: string) => setParam('q', value), [setParam])

  const refreshAll = () => {
    reloadDecks()
    reloadStats()
    reloadBooks()
    list.reload()
  }
  const deckNameOf = (card: VocabCard) =>
    deck !== DECK_ALL ? null : card.deckId === null ? 'Chưa phân loại' : (summary?.decks.find((d) => d.id === card.deckId)?.name ?? null)
  const selectedDeck = summary?.decks.find((d) => d.id === deck) ?? null
  const ready = list.state.status === 'ready' ? list.state : null
  const filtered = q !== '' || status !== null || examId !== null || deck !== DECK_ALL

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      {summary && (
        <div className="hidden lg:block">
          <VocabDeckSidebar
            summary={summary}
            books={books}
            value={deck}
            onChange={(d) => setParam('deck', d)}
            onCreate={() => setDeckForm({ kind: 'create' })}
            onRename={(d) => setDeckForm({ kind: 'rename', deck: d })}
            onDelete={(d) => askConfirm({ kind: 'deck', deck: d })}
          />
        </div>
      )}

      <div className="min-w-0 space-y-3">
        {decks.status === 'error' && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{decks.message}</p>
        )}
        <BookShortcutStrip books={books} />
        <VocabFiltersBar
          query={q}
          onQueryChange={setQuery}
          summary={summary}
          deck={deck}
          onDeckChange={(d) => setParam('deck', d)}
          status={status}
          onStatusChange={(s) => setParam('status', s ?? '')}
          sort={sort}
          onSortChange={(s) => setParam('sort', s)}
        />
        <VocabDeckMobileActions
          selected={selectedDeck}
          onCreate={() => setDeckForm({ kind: 'create' })}
          onRename={(d) => setDeckForm({ kind: 'rename', deck: d })}
          onDelete={(d) => askConfirm({ kind: 'deck', deck: d })}
        />
        {examId !== null && (
          <VocabExamChip title={ready ? (ready.cards[0]?.examTitle ?? null) : null} onClear={() => setParam('exam', '')} />
        )}

        <div className="flex items-start justify-between gap-2">
          <p className="text-muted-foreground pt-2 text-sm">{ready ? `${ready.total} từ` : ' '}</p>
          <div className="flex flex-wrap items-start justify-end gap-2">
            <Button
              type="button"
              onClick={() => setCardForm({ kind: 'manual', deckId: deck === DECK_ALL || deck === DECK_UNCATEGORIZED ? null : deck })}
            >
              <Plus />
              Thêm từ
            </Button>
            <VocabExportButton
              filter={filter}
              disabled={ready === null || !ready.exportable}
              hint={ready !== null && ready.total > 0 && !ready.exportable ? 'Từ của sổ có sẵn không xuất ra Excel được.' : null}
            />
          </div>
        </div>

        <div className="border-border bg-card overflow-hidden rounded-2xl border shadow-sm">
          {list.state.status === 'loading' && (
            <div className="flex justify-center p-10">
              <Loader2 className="text-muted-foreground size-6 animate-spin" />
            </div>
          )}
          {list.state.status === 'error' && (
            <p className="bg-destructive/10 text-destructive m-3 rounded-lg p-3 text-sm">{list.state.message}</p>
          )}
          {ready && ready.cards.length === 0 && (
            <p className="text-muted-foreground p-8 text-center text-sm">
              {q !== ''
                ? `Không có từ nào khớp “${q}”.`
                : examId !== null
                  ? 'Chưa có ghi chú nào từ đề này.'
                  : filtered
                    ? 'Không có từ nào khớp bộ lọc.'
                    : `Bôi đen một từ ở màn xem đáp án hoặc lịch sử để lưu vào sổ${books.length > 0 ? ', hoặc chọn một sổ có sẵn để học ngay' : ''}.`}
            </p>
          )}
          {ready && ready.cards.length > 0 && (
            <>
              <VocabCardTable
                cards={ready.cards}
                deckNameOf={deckNameOf}
                onEdit={(card) => setCardForm({ kind: 'edit', card })}
                onDelete={(card) => askConfirm({ kind: 'card', card })}
                onMove={(card) => askBookAction({ kind: 'move', card })}
                onUnfile={(card) => askBookAction({ kind: 'unfile', card })}
              />
              <div className="border-border flex flex-col items-center justify-between gap-3 border-t p-3 sm:flex-row sm:px-4">
                <p className="text-muted-foreground text-sm">{rangeLabel(page, ready.pageSize, ready.total)}</p>
                <NumericPagination page={page} pageSize={ready.pageSize} total={ready.total} onPageChange={(p) => setParam('page', String(p))} />
              </div>
            </>
          )}
        </div>
      </div>

      <VocabCardFormDialog
        mode={cardForm}
        onClose={() => setCardForm(null)}
        onSaved={() => {
          refreshAll()
          setCardForm(null)
        }}
      />
      <VocabDeckFormDialog
        mode={deckForm}
        onClose={() => setDeckForm(null)}
        onSaved={(saved) => {
          if (deckForm?.kind === 'create') setParam('deck', saved.id)
          reloadDecks()
          setDeckForm(null)
        }}
      />
      <VocabBookCardDialogs
        action={bookAction}
        open={bookActionOpen}
        onClose={() => setBookActionOpen(false)}
        onDone={refreshAll}
      />
      <VocabConfirmDialog
        open={confirmOpen}
        title={confirm?.kind === 'deck' ? `Xoá bộ “${confirm.deck.name}”?` : 'Xoá thẻ từ?'}
        description={
          confirm?.kind === 'deck'
            ? `Bộ có ${confirm.deck.cardCount} thẻ. Thẻ của bạn chuyển về Chưa phân loại, giữ lịch ôn. Từ của sổ có sẵn rời khỏi bộ: từ đã học giữ tiến độ, từ chưa học phải thêm lại.`
            : `Thẻ “${confirm?.kind === 'card' ? confirm.card.word : ''}” và lịch ôn của nó sẽ bị xoá.`
        }
        confirmLabel={confirm?.kind === 'deck' ? 'Xoá bộ' : 'Xoá thẻ'}
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          if (confirm?.kind === 'deck') {
            await vocabDeckDelete(confirm.deck.id)
            if (deck === confirm.deck.id) setParam('deck', DECK_ALL)
          } else if (confirm?.kind === 'card') {
            await vocabDelete(confirm.card.id)
          }
          refreshAll()
        }}
      />
    </div>
  )
}
