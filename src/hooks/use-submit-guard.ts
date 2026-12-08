import { useCallback, useMemo, useRef, useState } from 'react'

export type SubmitGuard = {
  pending: boolean
  run: (fn: () => Promise<void>) => Promise<void>
}

export function useSubmitGuard(): SubmitGuard {
  const runningRef = useRef(false)
  const [pending, setPending] = useState(false)

  const run = useCallback(async (fn: () => Promise<void>) => {
    // A ref (not state) blocks double-clicks before React re-renders with pending=true.
    if (runningRef.current) return
    runningRef.current = true
    setPending(true)
    try {
      await fn()
    } finally {
      runningRef.current = false
      setPending(false)
    }
  }, [])

  return useMemo(() => ({ pending, run }), [pending, run])
}
