/**
 * Chọn một file PDF, nhập khoảng trang, tải xuống file PDF chỉ chứa đúng khoảng đó.
 * Toàn bộ xử lý trong RAM tab — không request nào rời máy (xem `use-pdf-cutter.ts`).
 *
 * Input file LUÔN hiện và LUÔN dùng được, kể cả khi đang có lỗi — chọn file khác
 * phải là đường thoát sẵn có, không bị lỗi khoá lại.
 *
 * KHÔNG thêm ảnh, font ngoài, hay bất kỳ tài nguyên nào tải từ CDN ở file này — tiêu
 * chí kiểm là DevTools Network gần như trống (CLAUDE.md §10 bước 11). Icon lucide-react
 * không phát request (SVG inline trong bundle) nên vẫn dùng được.
 */
import { Scissors } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
    <Card className="py-4">
      <CardContent className="space-y-3 px-4">
        <Input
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
              <div className="space-y-1">
                <Label htmlFor="pdf-cutter-start" className="text-xs font-normal">
                  Từ trang
                </Label>
                <Input
                  id="pdf-cutter-start"
                  type="number"
                  min={1}
                  max={state.pageCount}
                  value={startText}
                  disabled={busy}
                  onChange={(e) => setStartText(e.target.value)}
                  className="w-24"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pdf-cutter-end" className="text-xs font-normal">
                  Đến trang
                </Label>
                <Input
                  id="pdf-cutter-end"
                  type="number"
                  min={1}
                  max={state.pageCount}
                  value={endText}
                  disabled={busy}
                  onChange={(e) => setEndText(e.target.value)}
                  className="w-24"
                />
              </div>
              <Button
                type="button"
                disabled={!rangeValid || state.kind === 'cutting'}
                onClick={() => void cutAndDownload(start, end)}
              >
                <Scissors />
                Cắt &amp; tải xuống
              </Button>
            </div>

            {state.kind === 'cutting' && (
              <p className="bg-primary-soft text-primary-soft-foreground rounded-lg p-3 text-xs">
                Đang cắt — giữ tab mở. File lớn có thể mất một lúc và trang sẽ đứng hình.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
