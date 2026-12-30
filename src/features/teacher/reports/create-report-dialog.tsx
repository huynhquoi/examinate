import { useState, type FormEvent } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import type { StudentProfile } from '../student-detail/use-student-detail'
import { PeriodFields } from './period-fields'
import { periodProblem } from './report-draft-form'
import { vnToday } from './report-format'
import { useCreateReport } from './use-reports'

type Props = { profile: StudentProfile; onCreated: (id: string, created: boolean) => void; onClose: () => void }

export function CreateReportDialog({ profile, onCreated, onClose }: Props) {
  const [from, setFrom] = useState(profile.class_starts_on ?? '')
  const [to, setTo] = useState(profile.class_ends_on ?? vnToday())
  const create = useCreateReport()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (create.isPending || periodProblem(from, to) !== null) return
    create.mutate({ studentId: profile.id, from, to }, { onSuccess: (r) => onCreated(r.id, r.created) })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !create.isPending && onClose()} title="Tạo báo cáo học tập">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-muted-foreground text-sm">
          {profile.class_starts_on === null
            ? 'Lớp chưa có ngày bắt đầu, bạn chọn kỳ báo cáo nhé.'
            : 'Kỳ báo cáo lấy sẵn theo ngày học của lớp, bạn sửa được.'}
        </p>
        <PeriodFields
          from={from}
          to={to}
          disabled={create.isPending}
          onChange={(nextFrom, nextTo) => {
            setFrom(nextFrom)
            setTo(nextTo)
          }}
        />
        <ErrorNote error={create.error} fallback="Không tạo được báo cáo." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={create.isPending || periodProblem(from, to) !== null}>
            {create.isPending ? 'Đang tạo…' : 'Tạo bản nháp'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
