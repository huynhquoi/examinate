import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { isValidDeckName, normalizeDeckName, VOCAB_LIMITS } from '@/lib/vocab/vocab-text'
import { VocabConflictError, vocabDeckCreate, vocabDeckRename } from '../vocab-api'
import type { VocabDeck } from '../vocab-types'
import { VocabDialogFrame } from './vocab-dialog-frame'

export type VocabDeckFormMode = { kind: 'create' } | { kind: 'rename'; deck: Pick<VocabDeck, 'id' | 'name'> }

type Props = {
  mode: VocabDeckFormMode | null
  onClose: () => void
  onSaved: (deck: Pick<VocabDeck, 'id' | 'name'>) => void
}

export function VocabDeckFormDialog({ mode, onClose, onSaved }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const guard = useSubmitGuard()

  useEffect(() => {
    if (mode === null) return
    setName(mode.kind === 'rename' ? mode.deck.name : '')
    setError(null)
  }, [mode])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === null) return
    void guard.run(async () => {
      const normalized = normalizeDeckName(name)
      if (!isValidDeckName(normalized)) {
        setError(`Tên bộ từ 1–${VOCAB_LIMITS.deckNameMax} ký tự.`)
        return
      }
      try {
        const deck =
          mode.kind === 'rename' ? await vocabDeckRename(mode.deck.id, normalized) : await vocabDeckCreate(normalized)
        onSaved(deck)
      } catch (err) {
        const known = err instanceof VocabConflictError || err instanceof PracticeRejectedError
        setError(known ? err.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
      }
    })
  }

  return (
    <VocabDialogFrame
      open={mode !== null}
      onOpenChange={(open) => !open && onClose()}
      title={mode?.kind === 'rename' ? 'Đổi tên bộ từ' : 'Tạo bộ từ'}
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="vocab-deck-name">Tên bộ</Label>
          <Input
            id="vocab-deck-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={VOCAB_LIMITS.deckNameMax}
            placeholder="Ví dụ: Part 7 văn phòng"
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={guard.pending}>
            {guard.pending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </VocabDialogFrame>
  )
}
