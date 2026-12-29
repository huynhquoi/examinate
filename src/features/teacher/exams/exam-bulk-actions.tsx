import { useState } from 'react'
import { Eye, EyeOff, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { BulkActionBar } from '../table/bulk-action-bar'
import type { TeacherExam } from '../use-exams'
import { ShowExamsDialog } from './show-exams-dialog'
import { TagExamsDialog } from './tag-exams-dialog'
import { useSetExamsDisabled } from './use-exam-bulk'

type Props = { exams: TeacherExam[]; onClear: () => void }

export function ExamBulkActions({ exams, onClear }: Props) {
  const [dialog, setDialog] = useState<'show' | 'tag' | null>(null)
  const hide = useSetExamsDisabled()
  const hidden = exams.filter((e) => e.is_disabled)
  const shown = exams.filter((e) => !e.is_disabled)

  const close = () => setDialog(null)
  const done = () => {
    close()
    onClear()
  }

  const hideShown = (button: HTMLElement) => {
    // The button is disabled while saving, which would drop the focus to the top of the page.
    button.closest<HTMLElement>('[data-focus-fallback]')?.focus()
    hide.mutate({ examIds: shown.map((e) => e.id), disabled: true }, { onSuccess: onClear })
  }

  return (
    <div className="space-y-2">
      <BulkActionBar count={exams.length} noun="đề" onClear={onClear}>
        <Button type="button" size="sm" variant="outline" onClick={() => setDialog('tag')}>
          <Tag />
          Gắn tag
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={shown.length === 0 || hide.isPending}
          onClick={(event) => hideShown(event.currentTarget)}
        >
          <EyeOff />
          {hide.isPending ? 'Đang ẩn…' : 'Ẩn đề'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={hidden.length === 0 || hide.isPending}
          onClick={() => setDialog('show')}
        >
          <Eye />
          Hiện đề
        </Button>
      </BulkActionBar>
      <ErrorNote error={hide.error} fallback="Ẩn đề thất bại." />

      {dialog === 'show' && <ShowExamsDialog exams={hidden} onDone={done} onClose={close} />}
      {dialog === 'tag' && <TagExamsDialog examIds={exams.map((e) => e.id)} onDone={done} onClose={close} />}
    </div>
  )
}
