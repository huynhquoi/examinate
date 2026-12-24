import { useCallback, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { applyXlsxUpdate, previewXlsxUpdate, StalePreviewError } from './xlsx-update-api'
import type { XlsxPreview } from './xlsx-update-types'

export function useXlsxUpdate(examId: string, onApplied: () => void) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<XlsxPreview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ack, setAck] = useState(false)
  const [done, setDone] = useState<{ questions: number; groups: number } | null>(null)
  const requestRef = useRef(0)
  const guard = useSubmitGuard()

  const reset = useCallback(() => {
    requestRef.current += 1
    setFile(null)
    setPreview(null)
    setPreviewing(false)
    setAck(false)
  }, [])

  const pick = useCallback(
    async (next: File | null) => {
      const id = ++requestRef.current
      setFile(next)
      setPreview(null)
      setAck(false)
      setError(null)
      setDone(null)
      if (!next) {
        setPreviewing(false)
        return
      }
      setPreviewing(true)
      try {
        const result = await previewXlsxUpdate(examId, next)
        if (id === requestRef.current) setPreview(result)
      } catch (e) {
        if (id === requestRef.current) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (id === requestRef.current) setPreviewing(false)
      }
    },
    [examId],
  )

  const retry = useCallback(() => {
    if (file) void pick(file)
  }, [file, pick])

  const apply = useCallback(async () => {
    if (!file || !preview || !preview.ok) return
    const hash = preview.diffHash
    await guard.run(async () => {
      setError(null)
      try {
        const r = await applyXlsxUpdate(examId, file, hash)
        reset()
        setDone({ questions: r.questionsUpdated, groups: r.groupsUpdated })
        onApplied()
      } catch (e) {
        if (e instanceof StalePreviewError) {
          setPreview(null)
          setAck(false)
        }
        setError(e instanceof Error ? e.message : String(e))
      }
    })
  }, [examId, file, guard, onApplied, preview, reset])

  return {
    file,
    preview,
    previewing,
    applying: guard.pending,
    error,
    done,
    ack,
    setAck,
    pick,
    retry,
    apply,
  }
}
