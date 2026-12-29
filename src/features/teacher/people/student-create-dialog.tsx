import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { StudentBulkImport, type ImportDraft } from '../components/student-bulk-import'
import { useClassOptions } from './use-people'

export function StudentCreateDialog({ onClose }: { onClose: () => void }) {
  const [classId, setClassId] = useState('')
  const [draft, setDraft] = useState<ImportDraft>('empty')
  const classes = useClassOptions()
  const saving = draft === 'saving'

  const close = () => {
    if (saving) return
    if (draft === 'unsaved' && !window.confirm('Còn học viên chưa được thêm. Đóng và bỏ phần đã nhập?')) return
    onClose()
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && close()} title="Tạo học viên">
      <div className="space-y-4">
        {classes.options?.length === 0 ? (
          <p className="text-sm">
            Chưa có lớp nào. Học viên mới phải thuộc một lớp:{' '}
            <Link to="/admin/classes" className="text-primary font-medium underline">
              tạo lớp trước
            </Link>
            .
          </p>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="new-student-class">Lớp</Label>
            <select
              id="new-student-class"
              required
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              disabled={classes.options === undefined || saving}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
            >
              <option value="" disabled>
                Chọn lớp trước
              </option>
              {(classes.options ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <ErrorNote error={classes.error} fallback="Không tải được danh sách lớp." />
        {classId !== '' && <StudentBulkImport classId={classId} onDraftChange={setDraft} />}
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={close} disabled={saving}>
            Đóng
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
