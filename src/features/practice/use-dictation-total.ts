import { useEffect, useState } from 'react'
import { dictationHistoryList } from '@/features/dictation/dictation-history-api'
import { readIdentityToken } from './practice-identity-store'

// null while loading or when the request fails; the tile then shows a dash.
export function useDictationTotal(): number | null {
  const [total, setTotal] = useState<number | null>(null)

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) return
    let cancelled = false
    dictationHistoryList(token, 1)
      .then((res) => {
        if (!cancelled) setTotal(res.total)
      })
      .catch(() => {
        // The tile is optional; the page works without it.
      })
    return () => {
      cancelled = true
    }
  }, [])

  return total
}
