import { useState } from 'react'
import { VocabFlashcardStart } from '@/features/vocab/components/vocab-flashcard-start'
import { useVocabLayout } from '@/features/vocab/vocab-layout-context'
import { DECK_ALL } from '@/features/vocab/vocab-types'

export function VocabFlashcardPage() {
  const { decks } = useVocabLayout()
  const [deck, setDeck] = useState(DECK_ALL)
  return (
    <VocabFlashcardStart
      summary={decks.status === 'ready' ? decks.summary : null}
      deck={deck}
      onDeckChange={setDeck}
    />
  )
}
