import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { VocabCardFormDialog, type VocabCardFormMode } from '../components/vocab-card-form-dialog'
import { VocabSaveBar } from '../components/vocab-save-bar'
import { type CapturedSelection, useSelectionCapture } from './use-selection-capture'

const SAVED_FLASH_MS = 2000

// Wraps the student <Outlet/>: its state changes never re-render the page, so selected text nodes survive.
export function VocabCaptureProvider({ children }: { children: ReactNode }) {
  const [captured, clearCaptured] = useSelectionCapture()
  const [draft, setDraft] = useState<CapturedSelection | null>(null)
  // Outlives the draft so the closing dialog animates out where it opened instead of jumping to body.
  const [dialogHost, setDialogHost] = useState<HTMLElement | null>(null)
  const [saved, setSaved] = useState<{ word: string; host: HTMLElement } | null>(null)

  useEffect(() => {
    if (saved === null) return
    const timer = window.setTimeout(() => setSaved(null), SAVED_FLASH_MS)
    return () => window.clearTimeout(timer)
  }, [saved])

  const mode = useMemo<VocabCardFormMode | null>(
    () => draft && { kind: 'capture', word: draft.word, sentence: draft.sentence, source: draft.source },
    [draft],
  )

  let bar: ReactNode = null
  if (draft === null && captured !== null && captured.host.isConnected) {
    const open = () => {
      setDialogHost(captured.host)
      setDraft(captured)
    }
    bar = <VocabSaveBar host={captured.host} word={captured.word} status="ready" onSave={open} />
  } else if (draft === null && saved !== null && saved.host.isConnected) {
    bar = <VocabSaveBar host={saved.host} word={saved.word} status="saved" onSave={() => {}} />
  }

  return (
    <>
      {children}
      {bar}
      <VocabCardFormDialog
        mode={mode}
        container={dialogHost}
        onClose={() => setDraft(null)}
        onSaved={(card) => {
          document.getSelection()?.removeAllRanges()
          clearCaptured()
          if (draft !== null) setSaved({ word: card.word, host: draft.host })
          setDraft(null)
        }}
      />
    </>
  )
}
