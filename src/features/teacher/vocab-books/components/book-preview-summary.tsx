import { TriangleAlert } from 'lucide-react'
import { removesTooMany } from '../book-import-queue'
import type { BookPreview } from '../vocab-books-api'

type Props = {
  preview: BookPreview
  confirmed: boolean
  locked: boolean
  onConfirm: (value: boolean) => void
}

const SAMPLE_LABELS = { added: 'Thêm', changed: 'Sửa', removed: 'Xoá' } as const
const SAMPLE_KINDS = ['added', 'changed', 'removed'] as const

export function BookPreviewSummary({ preview, confirmed, locked, onConfirm }: Props) {
  const { added, changed, removed, unchanged, currentCount, samples, ignoredColumns, editedOverwrites } = preview
  const isNew = preview.bookId === null
  const noChange = added + changed + removed === 0

  return (
    <div className="space-y-2 text-sm">
      {isNew ? (
        <p>{preview.wordCount} từ.</p>
      ) : noChange ? (
        <p>Không có từ nào thay đổi ({unchanged} từ giữ nguyên).</p>
      ) : (
        <>
          <p>
            Thêm <b>{added}</b>, sửa <b>{changed}</b>, xoá <b>{removed}</b>, giữ nguyên <b>{unchanged}</b>.
          </p>
          <ul className="text-muted-foreground">
            {SAMPLE_KINDS.filter((k) => samples[k].length > 0).map((k) => (
              <li key={k} className="break-words">
                {SAMPLE_LABELS[k]}: {samples[k].join(', ')}
                {preview[k] > samples[k].length && '…'}
              </li>
            ))}
          </ul>
        </>
      )}
      {ignoredColumns.length > 0 && (
        <p className="text-muted-foreground break-words">Bỏ qua cột lạ: {ignoredColumns.join(', ')}.</p>
      )}
      {editedOverwrites && editedOverwrites.count > 0 && (
        <div role="alert" className="border-destructive/40 bg-destructive/5 text-destructive space-y-1 rounded-lg border p-3">
          <p className="flex items-start gap-1.5 font-medium">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {editedOverwrites.count} từ đã sửa tay trên web sẽ bị ghi đè hoặc xoá theo file này.
          </p>
          <p className="break-words">
            {editedOverwrites.samples.join(', ')}
            {editedOverwrites.count > editedOverwrites.samples.length && '…'}
          </p>
        </div>
      )}
      {removesTooMany(preview) && (
        <div role="alert" className="border-destructive/40 bg-destructive/5 text-destructive space-y-2 rounded-lg border p-3">
          <p className="flex items-start gap-1.5 font-medium">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Lần nhập này xoá {removed} trên {currentCount} từ của sổ đang có. Kiểm tra lại tên sổ, có thể đây là file của sổ khác.
          </p>
          <label className="flex items-center gap-2 pointer-coarse:min-h-11">
            <input type="checkbox" checked={confirmed} disabled={locked} onChange={(e) => onConfirm(e.target.checked)} />
            Tôi hiểu, vẫn cập nhật sổ này
          </label>
        </div>
      )}
    </div>
  )
}
