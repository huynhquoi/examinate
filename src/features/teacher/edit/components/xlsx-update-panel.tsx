import { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ImportIssueList } from '@/features/teacher/import/components/import-issue-list'
import { useXlsxUpdate } from '../use-xlsx-update'
import { XlsxUpdatePreview } from './xlsx-update-preview'
import { hasWarnings } from '../xlsx-update-has-warnings'
import { XlsxUpdateWarnings } from './xlsx-update-warnings'

type Props = { examId: string; dirtyCount: number; busy: boolean; onApplied: () => void }

export function XlsxUpdatePanel({ examId, dirtyCount, busy, onApplied }: Props) {
  const [open, setOpen] = useState(false)
  const u = useXlsxUpdate(examId, onApplied)
  const locked = dirtyCount > 0 || busy
  const p = u.preview

  const onFile = (f: File | null) => {
    void u.pick(f)
  }

  const okPreview = p?.ok ? p : null
  const nothing = okPreview !== null && okPreview.totals.questions === 0 && okPreview.totals.groups === 0
  const blocked = okPreview?.guard.blocked === true
  const needAck = okPreview !== null && hasWarnings(okPreview)
  const canApply =
    !locked && okPreview !== null && !nothing && !blocked && (!needAck || u.ack) && !u.applying && !u.previewing

  return (
    <div className="space-y-3">
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <FileSpreadsheet />
        Cập nhật từ Excel…
      </Button>

      {u.done && (
        <p className="rounded-lg bg-emerald-500/10 p-3 text-sm">
          Đã cập nhật {u.done.questions} câu, {u.done.groups} nhóm.
        </p>
      )}

      {open && (
        <div className="space-y-3 rounded-xl border p-4">
          <p className="text-muted-foreground text-sm">
            Dùng đúng mẫu nhập đề (sheet Groups + Questions). Ghi đè câu hỏi, đáp án A–D, đáp án đúng, giải
            thích, passage, transcript. KHÔNG đổi audio/ảnh (cột audio_file/image_file bị bỏ qua), mẫu đục
            lỗ, hay cấu trúc đề. Lượt làm cũ của học viên giữ nguyên điểm.
          </p>

          {locked ? (
            <p className="rounded-lg bg-amber-500/10 p-3 text-sm">
              {dirtyCount > 0
                ? `Lưu hoặc huỷ ${dirtyCount} nhóm đang sửa trước khi cập nhật từ Excel.`
                : 'Đang lưu nhóm — chờ xong rồi cập nhật từ Excel.'}
            </p>
          ) : (
            <input
              key={u.file && !u.error ? 'picked' : 'empty'}
              type="file"
              accept=".xlsx"
              disabled={u.previewing || u.applying}
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
              className="block text-sm"
            />
          )}

          {u.previewing && <p className="text-muted-foreground text-sm">Đang đọc và so với đề…</p>}
          {u.applying && <p className="text-muted-foreground text-sm">Đang ghi…</p>}
          {u.error && <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{u.error}</p>}
          {u.file && !p && !u.previewing && !u.applying && (
            <Button type="button" variant="outline" size="sm" onClick={u.retry}>
              Xem trước lại
            </Button>
          )}

          {p && !p.ok && (
            <ImportIssueList
              issues={p.issues}
              issueCount={p.issueCount}
              issuesText={p.issuesText}
              title={`${p.issueCount} lỗi — chưa cập nhật được`}
            />
          )}

          {okPreview && blocked && (
            <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
              File này khác {Math.round(okPreview.guard.ratio * 1000) / 10}% nội dung tiếng Anh của đề (
              {okPreview.guard.changedCells}/{okPreview.guard.comparedCells} ô, ngưỡng 10%) — gần như chắc
              chắn là file của ĐỀ KHÁC. Không cập nhật được. Cần sửa nhiều nội dung tiếng Anh thì sửa từng
              nhóm bên dưới.
            </p>
          )}

          {okPreview && nothing && !blocked && (
            <p className="text-muted-foreground text-sm">File khớp đề — không có gì thay đổi.</p>
          )}

          {okPreview && !nothing && !blocked && (
            <>
              <XlsxUpdatePreview preview={okPreview} />
              <XlsxUpdateWarnings preview={okPreview} />
              {needAck && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={u.ack} onChange={(e) => u.setAck(e.target.checked)} />
                  Tôi đã đọc cảnh báo
                </label>
              )}
              <Button type="button" disabled={!canApply} onClick={() => void u.apply()}>
                Ghi đè {okPreview.totals.questions} câu, {okPreview.totals.groups} nhóm
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
