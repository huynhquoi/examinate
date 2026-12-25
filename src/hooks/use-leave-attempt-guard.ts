import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { useSessionUserId } from '@/features/auth/use-session'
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
  const signedIn = useSessionUserId() !== null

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

  // The login form covers the attempt: stay put, a dialog under it could not be answered.
  useEffect(() => {
    if (!signedIn && blocker.state === 'blocked') blocker.reset()
  }, [signedIn, blocker])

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
    dialogProps: { open: signedIn && blocker.state === 'blocked', onStay, onLeave },
  }
}
