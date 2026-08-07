/**
 * Cắt một khoảng trang khỏi một file PDF, toàn bộ trong RAM của tab — không request
 * nào rời máy. Bọc ba hàm thuần của `@/lib/pdf-cutter` bằng File/Blob/download.
 *
 * ─── VÌ SAO KHÔNG TANSTACK QUERY ─────────────────────────────────────────────
 *
 * Không phải vì CLAUDE.md §7 (rào đó chặn TanStack Query ở ĐƯỜNG THI). Ở đây lý do
 * khác hẳn: không tồn tại server state nào để cache — không có request nào cả, file
 * không rời máy GV. Đừng "chuẩn hoá" hook này bằng `useMutation`.
 *
 * ─── VÌ SAO PHẢI NHẢ MỘT NHỊP TRƯỚC KHI CẮT ──────────────────────────────────
 *
 * `pdf-lib` là code đồng bộ bọc trong Promise — cắt một file lớn chặn UI thread
 * thật. Nếu gọi `cutPdfPages` ngay sau `setState('cutting')`, React chưa kịp vẽ
 * lại DOM (browser chưa paint) thì thread đã bị `cutPdfPages` chiếm mất, và GV thấy
 * nút "Cắt & tải xuống" không phản ứng gì — rất dễ bấm lại nhiều lần. `await new
 * Promise(r => setTimeout(r, 0))` nhường một tick cho browser paint trạng thái
 * "cutting" trước khi block.
 */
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
  /**
   * TÁCH khỏi `state` — một khoảng trang gõ sai là chuyện thường, và nếu lỗi cũng
   * là một `kind` của state machine thì `pageCount`/`fileName` biến mất theo, buộc
   * GV chọn lại file có thể nặng vài trăm MB chỉ vì gõ nhầm một con số.
   */
  error: string | null
  loadFile: (file: File) => Promise<void>
  cutAndDownload: (start: number, end: number) => Promise<void>
  reset: () => void
}

const OOM_MESSAGE = 'Không đủ bộ nhớ để cắt file này. Thử một khoảng trang nhỏ hơn.'

export function usePdfCutter(): PdfCutter {
  const [state, setState] = useState<PdfCutterState>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  // Bytes gốc: KHÔNG đưa vào useState. Một file gần 500MB trong state nghĩa là mỗi
  // re-render kéo theo một tham chiếu sống tới toàn bộ buffer, không có gì để render
  // ra từ nó. `reset()` gán lại `null` để thực sự nhả RAM.
  const bytesRef = useRef<Uint8Array | null>(null)

  const reset = useCallback(() => {
    bytesRef.current = null
    setError(null)
    setState({ kind: 'idle' })
  }, [])

  const loadFile = useCallback(async (file: File) => {
    const sizeError = validatePdfFile(file)
    if (sizeError !== null) {
      // Không đọc bytes — state giữ nguyên `idle`, không chuyển sang `loading`.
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
    // Nhả một nhịp để browser paint trạng thái "cutting" trước khi chặn thread —
    // xem doc-comment ở đầu file.
    await new Promise((r) => setTimeout(r, 0))

    try {
      const cut = await cutPdfPages(bytes, start, end)
      // `pdf-lib` trả `Uint8Array<ArrayBufferLike>` — `BlobPart` chỉ nhận buffer
      // KHÔNG PHẢI `SharedArrayBuffer`. Copy qua `Uint8Array` mới để khớp kiểu.
      const blob = new Blob([new Uint8Array(cut.bytes)], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = buildCutFileName(fileName, start, end)
      anchor.click()
      // Revoke ngay sau click() huỷ mất lượt tải ở một số trình duyệt — trì hoãn 1s.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setState({ kind: 'ready', fileName, pageCount })
    } catch (err) {
      setError(err instanceof PdfCutError ? err.message : OOM_MESSAGE)
      setState({ kind: 'ready', fileName, pageCount })
    }
  }, [state])

  return { state, error, loadFile, cutAndDownload, reset }
}
