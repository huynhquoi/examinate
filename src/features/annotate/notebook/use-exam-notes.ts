import { useCallback, useEffect, useState } from 'react'
import { useSessionUserId } from '@/features/auth/use-session'
import { notePlainText } from './note-plain-text'
import { createNoteSaveQueue } from './note-save-queue'
import { listExamNotes, writeNote } from './notebook-api'
import type { Note, NoteContent, NoteTarget, SaveStatus } from './notebook-types'

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' }

// Text still being saved by a notebook that just unmounted; the next one must not load around it.
let lastFlush: Promise<void> = Promise.resolve()

export function useExamNotes(examId: string) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [notes, setNotes] = useState<ReadonlyMap<string, Note>>(new Map())
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' })
  const [attempt, setAttempt] = useState(0)
  const sessionUserId = useSessionUserId()
  const [ownerId] = useState(sessionUserId)
  const [queue] = useState(() =>
    createNoteSaveQueue({ write: (id, content) => writeNote(ownerId, id, content), onStatus: setSaveStatus }),
  )

  useEffect(() => {
    let stale = false
    setLoad({ status: 'loading' })
    lastFlush.then(() => listExamNotes(examId)).then(
      (rows) => {
        if (stale) return
        setNotes(new Map(rows.map((n) => [n.questionId, n])))
        setLoad({ status: 'ready' })
      },
      (e: Error) => {
        if (!stale) setLoad({ status: 'error', message: e.message })
      },
    )
    return () => {
      stale = true
    }
  }, [examId, attempt])

  useEffect(
    () => () => {
      lastFlush = queue.flush()
    },
    [queue],
  )

  // Signing back in after a lost session retries what could not be saved.
  useEffect(() => {
    if (sessionUserId !== null) void queue.flush()
  }, [queue, sessionUserId])

  useEffect(() => {
    const flush = () => void queue.flush()
    const onHide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [queue])

  const change = useCallback(
    (target: NoteTarget, content: NoteContent | null) => {
      const next = content !== null && notePlainText(content) !== '' ? content : null
      setNotes((prev) => {
        const copy = new Map(prev)
        if (next === null) copy.delete(target.questionId)
        else copy.set(target.questionId, { ...target, content: next })
        return copy
      })
      queue.change(target.questionId, next)
    },
    [queue],
  )

  return { load, notes, saveStatus, change, flush: queue.flush, reload: () => setAttempt((n) => n + 1) }
}
