import { useCallback, useEffect, useRef, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { BookNotFoundError, VocabConflictError } from './vocab-api'
import type { ReviewRating } from './vocab-types'

export type ReviewTally = Record<ReviewRating, number>

export type SessionPhase<C, B> =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; bookGone: boolean }
  | { kind: 'empty' }
  | { kind: 'card'; card: C; position: number; batchSize: number }
  | { kind: 'summary'; next: B | 'checking' | 'failed' }

type SessionError = { message: string; bookGone: boolean }

const EMPTY_TALLY: ReviewTally = { 1: 0, 2: 0, 3: 0, 4: 0 }

const errorOf = (err: unknown): SessionError => ({
  message: err instanceof PracticeRejectedError ? err.message : 'Không kết nối được máy chủ. Thử lại.',
  bookGone: err instanceof BookNotFoundError,
})

// `loadBatch` and `grade` must be stable (useCallback); mount with a key per source, one instance serves one source.
export function useFlashcardSession<C, B extends { cards: C[] }>(
  loadBatch: () => Promise<B>,
  grade: (card: C, rating: ReviewRating) => Promise<void>,
) {
  const [batch, setBatch] = useState<B | null>(null)
  const [index, setIndex] = useState(0)
  const [loadError, setLoadError] = useState<SessionError | null>(null)
  const [summaryNext, setSummaryNext] = useState<B | 'checking' | 'failed' | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [sending, setSending] = useState(false)
  const [rateError, setRateError] = useState<string | null>(null)
  const [tally, setTally] = useState<ReviewTally>(EMPTY_TALLY)
  // State updates are async: a ref blocks the second tap of a double tap before React re-renders.
  const sendingRef = useRef(false)

  const startBatch = useCallback((next: B) => {
    setBatch(next)
    setIndex(0)
    setFlipped(false)
    setRateError(null)
    setSummaryNext(null)
  }, [])

  const load = useCallback(() => {
    setLoadError(null)
    setBatch(null)
    loadBatch().then(startBatch, (err) => setLoadError(errorOf(err)))
  }, [loadBatch, startBatch])

  useEffect(load, [load])

  const finishBatch = useCallback(() => {
    setSummaryNext('checking')
    loadBatch().then(
      (next) => setSummaryNext(next),
      () => setSummaryNext('failed'),
    )
  }, [loadBatch])

  // rating null: the server refused the grade (409), so the card moves on without counting.
  const advance = useCallback(
    (rating: ReviewRating | null) => {
      if (rating !== null) setTally((t) => ({ ...t, [rating]: t[rating] + 1 }))
      setFlipped(false)
      setRateError(null)
      if (batch !== null && index + 1 < batch.cards.length) setIndex(index + 1)
      else finishBatch()
    },
    [batch, index, finishBatch],
  )

  const rate = useCallback(
    async (rating: ReviewRating) => {
      const card = batch?.cards[index]
      if (!card || !flipped || sendingRef.current || summaryNext !== null) return
      sendingRef.current = true
      setSending(true)
      try {
        await grade(card, rating)
        advance(rating)
      } catch (err) {
        const failure = errorOf(err)
        // 409: another request already graded this card (double tap, retry after timeout): move on.
        if (err instanceof VocabConflictError) advance(null)
        else if (failure.bookGone) setLoadError(failure)
        else setRateError(failure.message)
      } finally {
        sendingRef.current = false
        setSending(false)
      }
    },
    [batch, index, flipped, summaryNext, grade, advance],
  )

  const flip = useCallback(() => {
    if (!sendingRef.current) setFlipped((f) => !f)
  }, [])

  let phase: SessionPhase<C, B>
  if (loadError !== null) phase = { kind: 'error', ...loadError }
  else if (batch === null) phase = { kind: 'loading' }
  else if (summaryNext !== null) phase = { kind: 'summary', next: summaryNext }
  else if (batch.cards.length === 0) phase = { kind: 'empty' }
  else phase = { kind: 'card', card: batch.cards[index], position: index + 1, batchSize: batch.cards.length }

  return {
    phase,
    batch,
    flipped,
    sending,
    rateError,
    tally,
    reviewed: tally[1] + tally[2] + tally[3] + tally[4],
    flip,
    rate,
    retry: load,
    continueWith: startBatch,
  }
}
