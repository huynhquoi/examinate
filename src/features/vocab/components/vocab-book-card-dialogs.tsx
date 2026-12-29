import { vocabUpdate } from '../vocab-api'
import type { VocabCard } from '../vocab-types'
import { VocabConfirmDialog } from './vocab-confirm-dialog'
import { VocabDeckPickerDialog } from './vocab-deck-picker-dialog'

export type BookCardAction = { kind: 'move' | 'unfile'; card: VocabCard }

type Props = {
  action: BookCardAction | null
  open: boolean
  onClose: () => void
  onDone: () => void
}

// `action` stays set while closing so the text does not flip during the exit animation.
export function VocabBookCardDialogs({ action, open, onClose, onDone }: Props) {
  const card = action?.card
  return (
    <>
      <VocabDeckPickerDialog
        open={open && action?.kind === 'move'}
        title={`Chuyển “${card?.word ?? ''}” sang bộ khác`}
        initialDeckId={card?.deckId ?? null}
        confirmLabel="Chuyển"
        onClose={onClose}
        onPick={async (deckId) => {
          if (card) await vocabUpdate(card.id, { deckId })
          onDone()
        }}
      />
      <VocabConfirmDialog
        open={open && action?.kind === 'unfile'}
        title={`Gỡ “${card?.word ?? ''}” khỏi bộ?`}
        description="Từ vẫn còn trong sổ có sẵn. Từ đã học giữ nguyên lịch ôn."
        confirmLabel="Gỡ khỏi bộ"
        pendingLabel="Đang gỡ…"
        onClose={onClose}
        onConfirm={async () => {
          if (card) await vocabUpdate(card.id, { deckId: null })
          onDone()
        }}
      />
    </>
  )
}
