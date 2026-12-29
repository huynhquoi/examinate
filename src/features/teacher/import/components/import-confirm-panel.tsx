import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Database } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { Busy, ImportedNotice } from '../use-exam-import'

type Props = {
  title: string
  busy: Busy
  canImport: boolean
  imported: ImportedNotice | null
  onSubmit: (hidden: boolean) => void
}

export function ImportConfirmPanel({ title, busy, canImport, imported, onSubmit }: Props) {
  const [hidden, setHidden] = useState(false)

  let submitLabel = 'Nhập đề'
  if (busy.kind === 'uploading') submitLabel = `Đang tải media ${busy.done}/${busy.total}…`
  else if (busy.kind === 'importing') submitLabel = 'Đang ghi đề…'

  return (
    <Card className="py-4">
      <CardContent className="space-y-4 px-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Database className="size-5" />
          4. Xác nhận
        </h2>
        <p className="text-sm">
          Nhập đề <strong>{title}</strong>
        </p>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={hidden}
            disabled={busy.kind !== 'idle' || imported !== null}
            onChange={(e) => setHidden(e.target.checked)}
            className="accent-primary mt-0.5 block size-4 shrink-0 pointer-coarse:size-5"
          />
          <span>
            Ẩn đề sau khi nhập
            <span className="text-muted-foreground block">
              {hidden ? 'Đề được ẩn, bật lại ở trang Đề thi.' : 'Học viên thấy đề ngay sau khi nhập.'}
            </span>
          </span>
        </label>

        {imported === null ? (
          <Button type="button" disabled={!canImport} onClick={() => onSubmit(hidden)}>
            <Database />
            {submitLabel}
          </Button>
        ) : (
          <div
            role="alert"
            className={
              imported.hidden
                ? 'bg-muted space-y-2 rounded-lg p-3 text-sm'
                : 'bg-destructive/10 text-destructive space-y-2 rounded-lg p-3 text-sm'
            }
          >
            <p>
              {imported.hidden
                ? 'Đề đã nhập và đang ẩn. Lúc nhập, server chưa xác nhận cờ ẩn nên trang này đã ẩn lại, học viên có thể đã thấy đề trong chốc lát.'
                : 'Đề đã nhập nhưng CHƯA ẩn được, học viên đang thấy đề. Ẩn đề này ở trang Đề thi.'}
            </p>
            <Link to="/admin/exams" className="font-medium underline">
              Tới trang Đề thi
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
