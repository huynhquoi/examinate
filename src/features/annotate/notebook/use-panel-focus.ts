import { useEffect, useRef } from 'react'
import { isNotebookBeside } from './notebook-layout'

// Below `xl` the notebook covers the exam, so focus moves in on open and back to the opener on close.
export function usePanelFocus(open: boolean) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const panel = ref.current
    if (!open || panel === null) return
    const opener = document.activeElement
    if (!isNotebookBeside()) panel.focus()
    return () => {
      const active = document.activeElement
      if (opener instanceof HTMLElement && (active === document.body || panel.contains(active))) opener.focus()
    }
  }, [open])
  return ref
}
