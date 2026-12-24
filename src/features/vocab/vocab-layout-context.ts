import { useOutletContext } from 'react-router-dom'
import type { VocabDecksState } from './use-vocab-decks'
import type { VocabStatsState } from './use-vocab-stats'

export type VocabLayoutContext = {
  stats: VocabStatsState
  decks: VocabDecksState
  reloadStats: () => void
  reloadDecks: () => void
}

export const useVocabLayout = () => useOutletContext<VocabLayoutContext>()
