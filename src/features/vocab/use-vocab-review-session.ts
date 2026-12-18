import { useCallback, useEffect, useRef, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { VocabConflictError, vocabDue, vocabReview } from './vocab-api'
import type { DueBatch, DueCard, ReviewRating, VocabDeckFilter } from './vocab-types'

export type ReviewTally = Record<ReviewRating, number>

export type ReviewPhase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'empty' }
  | { kind: 'card'; card: DueCard; position: number; batchSize: number }
  | { kind: 'summary'; next: DueBatch | 'checking' | 'failed' }

const EMPTY_TALLY: ReviewTally = { 1: 0, 2: 0, 3: 0, 4: 0 }

const messageOf = (err: unknown) =>
  err instanceof PracticeRejectedError ? err.message : 'Không kết nối được máy chủ. Thử lại.'

// Mount with key={deck}: one hook instance serves exactly one deck filter.
export function useVocabReviewSession(deck: VocabDeckFilter) {
  const [batch, setBatch] = useState<DueBatch | null>(null)
  const [index, setIndex] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [summaryNext, setSummaryNext] = useState<DueBatch | 'checking' | 'failed' | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [sending, setSending] = useState(false)
  const [rateError, setRateError] = useState<string | null>(null)
  const [tally, setTally] = useState<ReviewTally>(EMPTY_TALLY)
  const [deckName, setDeckName] = useState<string | null>(null)
  // State updates are async: a ref blocks the second tap of a double tap before React re-renders.
  const sendingRef = useRef(false)

  const startBatch = useCallback((next: DueBatch) => {
    setDeckName(next.deckName)
    setBatch(next)
    setIndex(0)
    setFlipped(false)
    setRateError(null)
    setSummaryNext(null)
  }, [])

  const load = useCallback(() => {
    setLoadError(null)
    setBatch(null)
    vocabDue(deck).then(startBatch, (err) => setLoadError(messageOf(err)))
  }, [deck, startBatch])

  useEffect(load, [load])

  const finishBatch = useCallback(() => {
    setSummaryNext('checking')
    vocabDue(deck).then(
      (next) => setSummaryNext(next),
      () => setSummaryNext('failed'),
    )
  }, [deck])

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
        await vocabReview(card.id, rating, card.reps)
        advance(rating)
      } catch (err) {
        // 409: another request already graded this card (double tap, retry after timeout): move on.
        if (err instanceof VocabConflictError) advance(null)
        else setRateError(messageOf(err))
      } finally {
        sendingRef.current = false
        setSending(false)
      }
    },
    [batch, index, flipped, summaryNext, advance],
  )

  const flip = useCallback(() => setFlipped(true), [])

  const reviewed = tally[1] + tally[2] + tally[3] + tally[4]
  let phase: ReviewPhase
  if (loadError !== null) phase = { kind: 'error', message: loadError }
  else if (batch === null) phase = { kind: 'loading' }
  else if (summaryNext !== null) phase = { kind: 'summary', next: summaryNext }
  else if (batch.cards.length === 0) phase = { kind: 'empty' }
  else phase = { kind: 'card', card: batch.cards[index], position: index + 1, batchSize: batch.cards.length }

  return {
    phase,
    deckName,
    flipped,
    sending,
    rateError,
    tally,
    reviewed,
    flip,
    rate,
    retry: load,
    continueWith: startBatch,
  }
}
