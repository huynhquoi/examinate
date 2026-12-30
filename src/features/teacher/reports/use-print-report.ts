import { useCallback, useEffect } from 'react'

// Covers the browser's own print command too, not only our button.
export function usePrintReport(fileName: string | null): () => void {
  useEffect(() => {
    if (fileName === null) return
    let before: string | null = null
    const onBefore = () => {
      before ??= document.title
      document.title = fileName
    }
    const onAfter = () => {
      if (before !== null) document.title = before
      before = null
    }
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
      onAfter()
    }
  }, [fileName])

  return useCallback(() => window.print(), [])
}
