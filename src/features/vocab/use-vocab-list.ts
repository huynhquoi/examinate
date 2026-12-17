import { useCallback, useEffect, useRef, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { vocabList } from './vocab-api'
import { DECK_ALL, DECK_UNCATEGORIZED, type VocabCard, type VocabDeckFilter } from './vocab-types'

export type VocabListState =
  | { status: 'loading' }
  | {
      status: 'ready'
      cards: VocabCard[]
      total: number
      pageSize: number
      loadingMore: boolean
      moreFailed: boolean
    }
  | { status: 'error'; message: string }

const messageOf = (err: unknown) =>
  err instanceof PracticeRejectedError ? err.message : 'Không tải được sổ từ. Thử tải lại trang.'

function stillInFilter(card: VocabCard, deck: VocabDeckFilter): boolean {
  if (deck === DECK_ALL) return true
  return deck === DECK_UNCATEGORIZED ? card.deckId === null : card.deckId === deck
}

export function useVocabList(deck: VocabDeckFilter, q: string) {
  const [state, setState] = useState<VocabListState>({ status: 'loading' })
  const [version, setVersion] = useState(0)
  const filterKey = useRef('')

  useEffect(() => {
    let cancelled = false
    filterKey.current = `${deck}\n${q}\n${version}`
    setState({ status: 'loading' })
    vocabList({ deck, q, page: 1 })
      .then((res) => {
        if (cancelled) return
        const { cards, total, pageSize } = res
        setState({ status: 'ready', cards, total, pageSize, loadingMore: false, moreFailed: false })
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'error', message: messageOf(err) })
      })
    return () => {
      cancelled = true
    }
  }, [deck, q, version])

  const loadMore = useCallback(() => {
    if (state.status !== 'ready' || state.loadingMore) return
    const key = filterKey.current
    const { pageSize } = state
    const known = new Set(state.cards.map((c) => c.id))
    setState({ ...state, loadingMore: true, moreFailed: false })

    const fetchMore = async () => {
      const fresh: VocabCard[] = []
      let total = state.total
      // Page from the loaded count, not a counter: deletes/moves shift server offsets, so the first
      // page fetched may be mostly cards already shown; a second page then fills the gap.
      for (let i = 0; i < 2 && fresh.length < pageSize && known.size < total; i++) {
        const res = await vocabList({ deck, q, page: Math.floor(known.size / pageSize) + 1 })
        total = res.total
        const added = res.cards.filter((c) => !known.has(c.id))
        added.forEach((c) => known.add(c.id))
        fresh.push(...added)
        if (added.length === 0) break
      }
      return { fresh, total }
    }

    fetchMore()
      .then(({ fresh, total }) => {
        if (filterKey.current !== key) return
        setState((prev) => {
          if (prev.status !== 'ready') return prev
          const shown = new Set(prev.cards.map((c) => c.id))
          return { ...prev, cards: [...prev.cards, ...fresh.filter((c) => !shown.has(c.id))], total, loadingMore: false }
        })
      })
      .catch(() => {
        if (filterKey.current !== key) return
        setState((prev) => (prev.status === 'ready' ? { ...prev, loadingMore: false, moreFailed: true } : prev))
      })
  }, [state, deck, q])

  // Edits patch the loaded pages in place so "Tải thêm" progress is not lost.
  const replaceCard = useCallback(
    (card: VocabCard) =>
      setState((prev) => {
        if (prev.status !== 'ready') return prev
        if (stillInFilter(card, deck)) {
          return { ...prev, cards: prev.cards.map((c) => (c.id === card.id ? card : c)) }
        }
        return { ...prev, cards: prev.cards.filter((c) => c.id !== card.id), total: prev.total - 1 }
      }),
    [deck],
  )

  const removeCard = useCallback(
    (cardId: string) =>
      setState((prev) =>
        prev.status === 'ready'
          ? { ...prev, cards: prev.cards.filter((c) => c.id !== cardId), total: prev.total - 1 }
          : prev,
      ),
    [],
  )

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  return { state, loadMore, replaceCard, removeCard, reload }
}
