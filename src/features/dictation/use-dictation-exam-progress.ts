import { useEffect, useState } from 'react'
import { readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationHistoryList } from './dictation-history-api'

export type GroupProgress = { attempts: number; bestCorrect: number; blanksTotal: number }

export const groupProgressKey = (part: number, orderIndex: number) => `${part}-${orderIndex}`

export function useDictationExamProgress(examId: string): Map<string, GroupProgress> | null {
  const [progress, setProgress] = useState<Map<string, GroupProgress> | null>(null)

  useEffect(() => {
    setProgress(null)
    const token = readIdentityToken()
    if (token === null) return

    let cancelled = false
    dictationHistoryList(token, 1, examId)
      .then((res) => {
        if (cancelled) return
        const map = new Map<string, GroupProgress>()
        // Filter client-side too: an older function ignores examId and returns every exam.
        for (const a of res.attempts.filter((row) => row.examId === examId)) {
          const key = groupProgressKey(a.part, a.orderIndex)
          const prev = map.get(key)
          map.set(key, {
            attempts: (prev?.attempts ?? 0) + 1,
            bestCorrect: Math.max(prev?.bestCorrect ?? 0, a.correctCount),
            blanksTotal: a.blanksTotal,
          })
        }
        setProgress(map)
      })
      // Progress is only a hint; the group list still works without it.
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [examId])

  return progress
}
