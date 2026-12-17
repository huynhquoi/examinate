import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { VocabCardFormDialog, type VocabCardFormMode } from '@/features/vocab/components/vocab-card-form-dialog'
import { VocabCardListItem } from '@/features/vocab/components/vocab-card-list-item'
import { VocabConfirmDialog } from '@/features/vocab/components/vocab-confirm-dialog'
import { VocabDeckFilter } from '@/features/vocab/components/vocab-deck-filter'
import { VocabDeckFormDialog, type VocabDeckFormMode } from '@/features/vocab/components/vocab-deck-form-dialog'
import { VocabSearchBar } from '@/features/vocab/components/vocab-search-bar'
import { useVocabDecks } from '@/features/vocab/use-vocab-decks'
import { useVocabList } from '@/features/vocab/use-vocab-list'
import { vocabDeckDelete, vocabDelete } from '@/features/vocab/vocab-api'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabCard, type VocabDeck } from '@/features/vocab/vocab-types'

type Confirm = { kind: 'card'; card: VocabCard } | { kind: 'deck'; deck: VocabDeck }

export function VocabPage() {
  const [params, setParams] = useSearchParams()
  const decks = useVocabDecks()
  const summary = decks.state.status === 'ready' ? decks.state.summary : null
  const rawDeck = params.get('deck') || DECK_ALL
  // A deck deleted elsewhere (stale URL) falls back to "Tất cả" once the deck list is known.
  const stale =
    summary !== null &&
    rawDeck !== DECK_ALL &&
    rawDeck !== DECK_UNCATEGORIZED &&
    !summary.decks.some((d) => d.id === rawDeck)
  const deck = stale ? DECK_ALL : rawDeck
  const q = params.get('q') ?? ''
  const list = useVocabList(deck, q)
  const [cardForm, setCardForm] = useState<VocabCardFormMode | null>(null)
  const [deckForm, setDeckForm] = useState<VocabDeckFormMode | null>(null)
  // Kept after closing so the dialog text does not flip during its exit animation.
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const askConfirm = (c: Confirm) => {
    setConfirm(c)
    setConfirmOpen(true)
  }

  const setParam = useCallback(
    (key: 'deck' | 'q', value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value === '' || (key === 'deck' && value === DECK_ALL)) next.delete(key)
          else next.set(key, value)
          return next
        },
        // Typing must not stack one history entry per keystroke; switching decks may.
        { replace: key === 'q' },
      ),
    [setParams],
  )

  const setQuery = useCallback((value: string) => setParam('q', value), [setParam])

  const refreshAll = () => {
    decks.reload()
    list.reload()
  }
  const deckNameOf = (card: VocabCard) =>
    card.deckId === null ? 'Chưa phân loại' : (summary?.decks.find((d) => d.id === card.deckId)?.name ?? null)
  const counts =
    summary === null
      ? null
      : deck === DECK_ALL
        ? summary.total
        : deck === DECK_UNCATEGORIZED
          ? summary.uncategorized
          : (summary.decks.find((d) => d.id === deck) ?? null)

  return (
    <div className="w-full space-y-4">
      {decks.state.status === 'error' && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{decks.state.message}</p>
      )}
      {summary && (
        <VocabDeckFilter
          summary={summary}
          value={deck}
          onChange={(d) => setParam('deck', d)}
          onCreate={() => setDeckForm({ kind: 'create' })}
          onRename={(d) => setDeckForm({ kind: 'rename', deck: d })}
          onDelete={(d) => askConfirm({ kind: 'deck', deck: d })}
        />
      )}

      <VocabSearchBar
        query={q}
        onQueryChange={setQuery}
        onAdd={() => setCardForm({ kind: 'manual', deckId: deck === DECK_ALL || deck === DECK_UNCATEGORIZED ? null : deck })}
      />

      {counts && (
        <p className="text-muted-foreground text-sm">
          {counts.cardCount} thẻ · {counts.dueCount} thẻ đến hạn ôn
        </p>
      )}

      {list.state.status === 'loading' && (
        <div className="flex justify-center p-6">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}
      {list.state.status === 'error' && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{list.state.message}</p>
      )}
      {list.state.status === 'ready' && list.state.cards.length === 0 && (
        <p className="border-border text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          {q !== '' ? `Không có từ nào khớp “${q}”.` : 'Bôi đen một từ ở màn xem đáp án hoặc lịch sử để lưu vào sổ.'}
        </p>
      )}
      {list.state.status === 'ready' && list.state.cards.length > 0 && (
        <>
          <ul className="space-y-2">
            {list.state.cards.map((card) => (
              <VocabCardListItem
                key={card.id}
                card={card}
                deckName={deck === DECK_ALL ? deckNameOf(card) : null}
                onEdit={() => setCardForm({ kind: 'edit', card })}
                onDelete={() => askConfirm({ kind: 'card', card })}
              />
            ))}
          </ul>
          {list.state.cards.length < list.state.total && (
            <div className="flex flex-col items-center gap-1">
              <Button type="button" variant="outline" onClick={list.loadMore} disabled={list.state.loadingMore}>
                {list.state.loadingMore ? 'Đang tải…' : 'Tải thêm'}
              </Button>
              {list.state.moreFailed && <p className="text-destructive text-sm">Không tải thêm được. Thử lại.</p>}
            </div>
          )}
        </>
      )}

      <VocabCardFormDialog
        mode={cardForm}
        onClose={() => setCardForm(null)}
        onSaved={(card) => {
          if (cardForm?.kind === 'edit') {
            list.replaceCard(card)
            decks.reload()
          } else refreshAll()
          setCardForm(null)
        }}
      />
      <VocabDeckFormDialog
        mode={deckForm}
        onClose={() => setDeckForm(null)}
        onSaved={(saved) => {
          if (deckForm?.kind === 'create') setParam('deck', saved.id)
          decks.reload()
          setDeckForm(null)
        }}
      />
      <VocabConfirmDialog
        open={confirmOpen}
        title={confirm?.kind === 'deck' ? `Xoá bộ “${confirm.deck.name}”?` : 'Xoá thẻ từ?'}
        description={
          confirm?.kind === 'deck'
            ? `${confirm.deck.cardCount} thẻ trong bộ sẽ chuyển về Chưa phân loại, lịch ôn giữ nguyên.`
            : `Thẻ “${confirm?.kind === 'card' ? confirm.card.word : ''}” và lịch ôn của nó sẽ bị xoá.`
        }
        confirmLabel={confirm?.kind === 'deck' ? 'Xoá bộ' : 'Xoá thẻ'}
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          if (confirm?.kind === 'deck') {
            await vocabDeckDelete(confirm.deck.id)
            if (deck === confirm.deck.id) setParam('deck', DECK_ALL)
            refreshAll()
          } else if (confirm?.kind === 'card') {
            await vocabDelete(confirm.card.id)
            list.removeCard(confirm.card.id)
            decks.reload()
          }
        }}
      />
    </div>
  )
}
