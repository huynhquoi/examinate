import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { shouldBlockLeave } from './should-block-leave-attempt'

export type LeaveAttemptDialogProps = {
  open: boolean
  onStay: () => void
  onLeave: () => void
}

export type LeaveAttemptGuard = {
  allowLeave: () => void
  dialogProps: LeaveAttemptDialogProps
}

export function useLeaveAttemptGuard(enabled = true): LeaveAttemptGuard {
  const allowRef = useRef(false)

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    shouldBlockLeave({ enabled, allowed: allowRef.current, currentLocation, nextLocation }),
  )

  useEffect(() => {
    if (!enabled) return
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [enabled])

  const allowLeave = useCallback(() => {
    allowRef.current = true
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const onStay = useCallback(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const onLeave = useCallback(() => {
    if (blocker.state === 'blocked') blocker.proceed()
  }, [blocker])

  return {
    allowLeave,
    dialogProps: { open: blocker.state === 'blocked', onStay, onLeave },
  }
}
