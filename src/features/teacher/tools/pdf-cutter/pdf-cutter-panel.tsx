/**
 * Chọn một file PDF, nhập khoảng trang, tải xuống file PDF chỉ chứa đúng khoảng đó.
 * Toàn bộ xử lý trong RAM tab — không request nào rời máy (xem `use-pdf-cutter.ts`).
 *
 * Input file LUÔN hiện và LUÔN dùng được, kể cả khi đang có lỗi — chọn file khác
 * phải là đường thoát sẵn có, không bị lỗi khoá lại.
 */
import { useState } from 'react'
import { usePdfCutter } from './use-pdf-cutter'

export function PdfCutterPanel() {
  const { state, error, loadFile, cutAndDownload } = usePdfCutter()
  const [startText, setStartText] = useState('')
  const [endText, setEndText] = useState('')

  const hasFile = state.kind === 'ready' || state.kind === 'cutting'
  const busy = state.kind === 'loading' || state.kind === 'cutting'
  const pageCount = hasFile ? state.pageCount : null

  const start = Number(startText)
  const end = Number(endText)
  // Kiểm ở đây CHỈ để làm mờ nút và báo sớm — `cutPdfPages` vẫn tự kiểm lại toàn bộ
  // range, lib thuần không tin caller.
  const rangeValid =
    pageCount !== null &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 1 &&
    end <= pageCount &&
    start <= end

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <input
        type="file"
        accept=".pdf,application/pdf"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) {
            setStartText('')
            setEndText('')
            void loadFile(file)
          }
        }}
        className="border-border w-full rounded-lg border p-2 text-sm disabled:opacity-50"
      />

      <p className="text-muted-foreground text-xs">
        Số trang tính theo trình xem PDF (kể cả bìa), không phải số in trên giấy.
      </p>

      {state.kind === 'loading' && <p className="text-xs">Đang đọc file…</p>}

      {error !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{error}</p>
      )}

      {hasFile && (
        <>
          <p className="text-sm">
            <strong>{state.fileName}</strong> — Tổng {state.pageCount} trang
          </p>

          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs">
              <span className="text-muted-foreground mb-1 block">Từ trang</span>
              <input
                type="number"
                min={1}
                max={state.pageCount}
                value={startText}
                disabled={busy}
                onChange={(e) => setStartText(e.target.value)}
                className="border-border w-24 rounded-md border bg-transparent px-2 py-1 text-sm disabled:opacity-50"
              />
            </label>
            <label className="text-xs">
              <span className="text-muted-foreground mb-1 block">Đến trang</span>
              <input
                type="number"
                min={1}
                max={state.pageCount}
                value={endText}
                disabled={busy}
                onChange={(e) => setEndText(e.target.value)}
                className="border-border w-24 rounded-md border bg-transparent px-2 py-1 text-sm disabled:opacity-50"
              />
            </label>
            <button
              type="button"
              disabled={!rangeValid || state.kind === 'cutting'}
              onClick={() => void cutAndDownload(start, end)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Cắt &amp; tải xuống
            </button>
          </div>

          {state.kind === 'cutting' && (
            <p className="bg-amber-500/10 rounded-lg p-3 text-xs text-amber-700 dark:text-amber-400">
              Đang cắt — giữ tab mở. File lớn có thể mất một lúc và trang sẽ đứng hình.
            </p>
          )}
        </>
      )}
    </section>
  )
}
