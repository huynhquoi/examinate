import { useEffect, useState } from 'react'
import { vocabExamCounts } from '@/features/vocab/vocab-api'

// null while loading or on failure: the card simply hides the note count.
export function useVocabExamCounts(): Map<string, number> | null {
  const [counts, setCounts] = useState<Map<string, number> | null>(null)

  useEffect(() => {
    let cancelled = false
    vocabExamCounts()
      .then((rows) => {
        if (!cancelled) setCounts(new Map(rows.map((r) => [r.examId, r.count])))
      })
      .catch(() => {
        if (!cancelled) setCounts(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return counts
}
