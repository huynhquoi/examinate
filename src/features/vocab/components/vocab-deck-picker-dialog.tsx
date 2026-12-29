import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { isValidDeckName, normalizeDeckName, VOCAB_LIMITS } from '@/lib/vocab/vocab-text'
import { readLastDeck, saveLastDeck } from '../last-vocab-deck-store'
import { VocabConflictError, vocabDeckCreate } from '../vocab-api'
import { useVocabLayout } from '../vocab-layout-context'
import { VocabDialogFrame } from './vocab-dialog-frame'

const NEW_DECK = 'new'

type Props = {
  open: boolean
  title: string
  initialDeckId: string | null
  confirmLabel: string
  onClose: () => void
  onPick: (deckId: string) => Promise<void>
}

// Files into a real deck only; "Chưa phân loại" is not a choice here.
export function VocabDeckPickerDialog({ open, title, initialDeckId, confirmLabel, onClose, onPick }: Props) {
  const { decks, reloadDecks } = useVocabLayout()
  const [choice, setChoice] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const guard = useSubmitGuard()

  useEffect(() => {
    if (!open) return
    setChoice(null)
    setName('')
    setError(null)
  }, [open])

  const options = decks.status === 'ready' ? decks.summary.decks : []
  const known = (id: string | null) => (id !== null && options.some((d) => d.id === id) ? id : null)
  const value = choice ?? known(initialDeckId) ?? known(readLastDeck()) ?? options[0]?.id ?? NEW_DECK

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void guard.run(async () => {
      setError(null)
      try {
        let deckId = value
        if (deckId === NEW_DECK) {
          const normalized = normalizeDeckName(name)
          if (!isValidDeckName(normalized)) {
            setError(`Tên bộ từ 1–${VOCAB_LIMITS.deckNameMax} ký tự.`)
            return
          }
          deckId = (await vocabDeckCreate(normalized)).id
          // Keep the new deck selected: if filing fails, a retry must not create it twice.
          setChoice(deckId)
          reloadDecks()
        }
        await onPick(deckId)
        saveLastDeck(deckId)
        onClose()
      } catch (err) {
        const shown = err instanceof VocabConflictError || err instanceof PracticeRejectedError
        setError(shown ? err.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
      }
    })
  }

  return (
    <VocabDialogFrame open={open} onOpenChange={(next) => !next && onClose()} title={title}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="vocab-deck-picker">Bộ từ</Label>
          <select
            id="vocab-deck-picker"
            value={value}
            onChange={(e) => setChoice(e.target.value)}
            className="border-input bg-background h-10 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-11 pointer-coarse:text-base"
          >
            {options.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
            {value !== NEW_DECK && known(value) === null && <option value={value}>{name || 'Bộ vừa tạo'}</option>}
            <option value={NEW_DECK}>+ Tạo bộ mới</option>
          </select>
        </div>
        {value === NEW_DECK && (
          <div className="space-y-1.5">
            <Label htmlFor="vocab-deck-picker-name">Tên bộ mới</Label>
            <Input
              id="vocab-deck-picker-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={VOCAB_LIMITS.deckNameMax}
              placeholder="Ví dụ: Part 7 văn phòng"
              required
            />
          </div>
        )}
        {decks.status === 'error' && <p className="text-muted-foreground text-sm">{decks.message}</p>}
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={guard.pending || decks.status === 'loading'}>
            {guard.pending ? 'Đang lưu…' : confirmLabel}
          </Button>
        </div>
      </form>
    </VocabDialogFrame>
  )
}
