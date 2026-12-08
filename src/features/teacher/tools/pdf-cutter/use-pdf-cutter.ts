import { useCallback, useRef, useState } from 'react'
import { buildCutFileName, cutPdfPages, PdfCutError, readPdfPageCount } from '@/lib/pdf-cutter/cut-pdf-pages'
import { validatePdfFile } from '@/lib/pdf-cutter/validate-pdf-file'

export type PdfCutterState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; fileName: string; pageCount: number }
  | { kind: 'cutting'; fileName: string; pageCount: number }

export type PdfCutter = {
  state: PdfCutterState
  error: string | null
  loadFile: (file: File) => Promise<void>
  cutAndDownload: (start: number, end: number) => Promise<void>
  reset: () => void
}

const OOM_MESSAGE = 'Không đủ bộ nhớ để cắt file này. Thử một khoảng trang nhỏ hơn.'

export function usePdfCutter(): PdfCutter {
  const [state, setState] = useState<PdfCutterState>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  // Keep the raw bytes in a ref, not state, so a huge PDF is not retained across re-renders.
  const bytesRef = useRef<Uint8Array | null>(null)

  const reset = useCallback(() => {
    bytesRef.current = null
    setError(null)
    setState({ kind: 'idle' })
  }, [])

  const loadFile = useCallback(async (file: File) => {
    const sizeError = validatePdfFile(file)
    if (sizeError !== null) {
      setError(sizeError)
      return
    }

    setError(null)
    setState({ kind: 'loading' })
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const pageCount = await readPdfPageCount(bytes)
      bytesRef.current = bytes
      setState({ kind: 'ready', fileName: file.name, pageCount })
    } catch (err) {
      bytesRef.current = null
      setError(err instanceof PdfCutError ? err.message : OOM_MESSAGE)
      setState({ kind: 'idle' })
    }
  }, [])

  const cutAndDownload = useCallback(async (start: number, end: number) => {
    if (state.kind !== 'ready') return
    const bytes = bytesRef.current
    if (bytes === null) return

    const { fileName, pageCount } = state
    setError(null)
    setState({ kind: 'cutting', fileName, pageCount })
    // Yield a tick so the 'cutting' state paints before the synchronous pdf-lib work blocks the thread.
    await new Promise((r) => setTimeout(r, 0))

    try {
      const cut = await cutPdfPages(bytes, start, end)
      const blob = new Blob([new Uint8Array(cut.bytes)], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = buildCutFileName(fileName, start, end)
      anchor.click()
      // Revoking right after click() cancels the download in some browsers.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setState({ kind: 'ready', fileName, pageCount })
    } catch (err) {
      setError(err instanceof PdfCutError ? err.message : OOM_MESSAGE)
      setState({ kind: 'ready', fileName, pageCount })
    }
  }, [state])

  return { state, error, loadFile, cutAndDownload, reset }
}
