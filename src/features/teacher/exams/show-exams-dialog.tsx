import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import type { TeacherExam } from '../use-exams'
import { useSetExamsDisabled } from './use-exam-bulk'

type Props = { exams: TeacherExam[]; onDone: () => void; onClose: () => void }

export function ShowExamsDialog({ exams: ticked, onDone, onClose }: Props) {
  // The list behind can refetch while this is open; what gets shown stays exactly what is listed here.
  const [exams] = useState(ticked)
  const setDisabled = useSetExamsDisabled()
  const show = () =>
    setDisabled.mutate({ examIds: exams.map((e) => e.id), disabled: false }, { onSuccess: onDone })

  return (
    <DialogFrame
      open
      onOpenChange={(open) => !open && !setDisabled.isPending && onClose()}
      title={`Hiện ${exams.length} đề`}
    >
      <div className="space-y-4">
        <p className="text-destructive flex items-start gap-1.5 text-sm font-medium">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          Học viên đã định danh sẽ thấy đề, đáp án, giải thích và transcript.
        </p>
        <ul className="border-border max-h-60 list-inside list-disc space-y-1 overflow-y-auto rounded-lg border p-3 text-sm">
          {exams.map((exam) => (
            <li key={exam.id}>{exam.title}</li>
          ))}
        </ul>
        <ErrorNote error={setDisabled.error} fallback="Hiện đề thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={setDisabled.isPending}>
            Thôi
          </Button>
          <Button type="button" variant="destructive" onClick={show} disabled={setDisabled.isPending}>
            {setDisabled.isPending ? 'Đang hiện…' : 'Tôi hiểu, vẫn hiện'}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
