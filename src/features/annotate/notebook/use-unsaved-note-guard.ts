import { useEffect } from 'react'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import type { SaveStatus } from './notebook-types'

// A failed save blocks in-app navigation too; a running one only needs to survive the tab closing.
export function useUnsavedNoteGuard(status: SaveStatus['kind']) {
  const { dialogProps } = useLeaveAttemptGuard(status === 'error')
  useEffect(() => {
    if (status !== 'saving') return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])
  return dialogProps
}
