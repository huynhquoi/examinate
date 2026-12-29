import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { isValidVocabWord, normalizeVocabWord, VOCAB_LIMITS } from '@/lib/vocab/vocab-text'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { readLastDeck, saveLastDeck } from '../last-vocab-deck-store'
import { VocabConflictError, vocabCreate, vocabDeckList, vocabUpdate } from '../vocab-api'
import type { VocabCard, VocabDeck, VocabSource } from '../vocab-types'
import { VocabDeckSelect } from './vocab-deck-select'
import { VocabDialogFrame } from './vocab-dialog-frame'

export type VocabCardFormMode =
  | { kind: 'capture'; word: string; sentence: string | null; source: VocabSource }
  | { kind: 'manual'; deckId: string | null }
  | { kind: 'edit'; card: VocabCard }

type Props = {
  mode: VocabCardFormMode | null
  container?: HTMLElement | null
  onClose: () => void
  onSaved: (card: VocabCard) => void
}

type FormError = { message: string; duplicateOf?: string }

const TITLE = { capture: 'Lưu từ vào sổ', manual: 'Thêm từ', edit: 'Sửa thẻ từ' } as const

function errorOf(err: unknown, word: string): FormError {
  if (err instanceof VocabConflictError) {
    // No cardId: the word sits in a shared book, which the notebook list does not show.
    return err.code === 'duplicate_word' && err.cardId !== null ? { message: err.message, duplicateOf: word } : { message: err.message }
  }
  if (err instanceof PracticeRejectedError) return { message: err.message }
  return { message: 'Không lưu được. Kiểm tra mạng rồi thử lại.' }
}

function initialDeck(mode: VocabCardFormMode): string | null {
  if (mode.kind === 'edit') return mode.card.deckId
  return mode.kind === 'manual' ? mode.deckId : readLastDeck()
}

export function VocabCardFormDialog({ mode, container, onClose, onSaved }: Props) {
  const [word, setWord] = useState('')
  const [meaning, setMeaning] = useState('')
  const [context, setContext] = useState('')
  const [deckId, setDeckId] = useState<string | null>(null)
  const [decks, setDecks] = useState<Pick<VocabDeck, 'id' | 'name'>[] | null>(null)
  const [decksFailed, setDecksFailed] = useState(false)
  const [error, setError] = useState<FormError | null>(null)
  const guard = useSubmitGuard()

  useEffect(() => {
    if (mode === null) return
    const card = mode.kind === 'edit' ? mode.card : null
    setWord(mode.kind === 'capture' ? mode.word : (card?.word ?? ''))
    setMeaning(card?.meaning ?? '')
    setContext(mode.kind === 'capture' ? (mode.sentence ?? '') : (card?.contextSentence ?? ''))
    setError(null)
    setDecks(null)
    setDecksFailed(false)
    const wanted = initialDeck(mode)
    let cancelled = false
    vocabDeckList()
      .then(({ decks: list }) => {
        if (cancelled) return
        setDecks(list)
        // A remembered deck deleted elsewhere falls back to "Chưa phân loại".
        setDeckId(list.some((d) => d.id === wanted) ? wanted : null)
      })
      .catch(() => {
        if (cancelled) return
        setDecks([])
        setDecksFailed(true)
        setDeckId(null)
      })
    return () => {
      cancelled = true
    }
  }, [mode])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === null) return
    void guard.run(async () => {
      const normalized = normalizeVocabWord(word)
      if (!isValidVocabWord(normalized)) {
        setError({ message: `Nhập từ cần lưu (tối đa ${VOCAB_LIMITS.wordMax} ký tự).` })
        return
      }
      const base = { word: normalized, meaning, contextSentence: context }
      try {
        const card =
          mode.kind === 'edit'
            ? // Without the deck list an edit must not silently move the card to "Chưa phân loại".
              await vocabUpdate(mode.card.id, decksFailed ? base : { ...base, deckId })
            : await vocabCreate({ ...base, deckId }, mode.kind === 'capture' ? mode.source : { kind: 'manual' })
        if (mode.kind !== 'edit' && !decksFailed) saveLastDeck(deckId)
        onSaved(card)
      } catch (err) {
        setError(errorOf(err, normalized))
      }
    })
  }

  return (
    <VocabDialogFrame
      open={mode !== null}
      onOpenChange={(open) => !open && onClose()}
      title={mode ? TITLE[mode.kind] : ''}
      container={container}
    >
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="vocab-word">Từ</Label>
          <Input id="vocab-word" value={word} onChange={(e) => setWord(e.target.value)} maxLength={VOCAB_LIMITS.wordMax} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vocab-meaning">Nghĩa</Label>
          <Textarea id="vocab-meaning" value={meaning} onChange={(e) => setMeaning(e.target.value)} maxLength={VOCAB_LIMITS.meaningMax} rows={2} placeholder="Để trống, điền sau cũng được" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vocab-context">Câu ngữ cảnh</Label>
          <Textarea id="vocab-context" value={context} onChange={(e) => setContext(e.target.value)} maxLength={VOCAB_LIMITS.contextMax} rows={3} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="vocab-deck">Bộ từ</Label>
          <VocabDeckSelect id="vocab-deck" decks={decks} value={deckId} onChange={setDeckId} disabled={decksFailed} />
          {decksFailed && (
            <p className="text-muted-foreground text-xs">
              Không tải được danh sách bộ: {mode?.kind === 'edit' ? 'thẻ giữ nguyên bộ hiện tại.' : 'thẻ sẽ vào Chưa phân loại.'}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error.message}{' '}
            {error.duplicateOf && (
              <Link to={`/vocab?q=${encodeURIComponent(error.duplicateOf)}`} onClick={onClose} className="underline">
                Xem thẻ đã có
              </Link>
            )}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={guard.pending || decks === null}>
            {guard.pending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </VocabDialogFrame>
  )
}
