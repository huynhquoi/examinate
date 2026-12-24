import { useMemo, useState } from 'react'
import { Check, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { VocabConfirmDialog } from '@/features/vocab/components/vocab-confirm-dialog'
import { countQuestions } from '../exam-capabilities'
import { readIdentityToken } from '../practice-identity-store'
import type { StudyProgressPart } from '../practice-study-types'
import type { PracticeExamCard } from '../practice-types'
import { progressPercent } from '../study-session-logic'
import { useStudyProgress } from '../use-study-progress'
import { PartCheckboxGrid } from './part-checkbox-grid'

type Props = {
  exam: PracticeExamCard
  selected: Set<number>
  onSelectedChange: (next: Set<number>) => void
  onStart: (parts: number[]) => void
}

function PartProgressRow({ row }: { row: StudyProgressPart }) {
  const complete = row.total > 0 && row.done >= row.total
  return (
    <li className="flex items-center gap-3 text-xs">
      <span className="w-12 shrink-0 font-medium">Part {row.part}</span>
      <div className="bg-muted h-1.5 min-w-4 flex-1 overflow-hidden rounded-full">
        <div className="bg-primary-ink h-full" style={{ width: `${progressPercent(row.done, row.total)}%` }} />
      </div>
      <span className="text-muted-foreground flex shrink-0 items-center justify-end gap-1 whitespace-nowrap tabular-nums">
        {row.done}/{row.total} câu đã làm
        {complete && <Check aria-label="Đã làm hết" className="size-3.5 text-emerald-600 dark:text-emerald-400" />}
      </span>
    </li>
  )
}

export function StudyModeTab({ exam, selected, onSelectedChange, onStart }: Props) {
  const identityToken = useMemo(() => readIdentityToken(), [])
  const { state, reset } = useStudyProgress(identityToken, exam.id)
  const [confirming, setConfirming] = useState(false)

  const rows = state.status === 'ready' ? state.parts.filter((r) => exam.parts.includes(r.part)) : []
  const picked = rows.filter((r) => selected.has(r.part))
  const doneOfPicked = picked.reduce((n, r) => n + r.done, 0)
  const totalOfPicked = picked.reduce((n, r) => n + r.total, 0)
  const resettable = picked.filter((r) => r.done > 0).map((r) => r.part)
  const sortedSelected = [...selected].sort((a, b) => a - b)

  return (
    <div className="space-y-4">
      <div className="bg-muted flex gap-3 rounded-2xl p-4 text-sm">
        <Info aria-hidden className="text-muted-foreground mt-0.5 size-4 shrink-0" />
        <p className="text-muted-foreground">
          Xem đáp án và giải thích ngay sau mỗi câu hoặc nhóm câu. Tiến độ được lưu, lần sau bạn làm tiếp các câu
          chưa làm.
        </p>
      </div>

      <section className="bg-card border-border space-y-3 rounded-2xl border p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Chọn Part để luyện</h3>
          {picked.length > 0 && (
            <span className="text-muted-foreground text-xs tabular-nums">
              {doneOfPicked}/{totalOfPicked} câu đã làm
            </span>
          )}
        </div>
        <PartCheckboxGrid exam={exam} selected={selected} onChange={onSelectedChange} />

        {rows.length > 0 && (
          <ul aria-label="Tiến độ từng Part" className="border-border space-y-2 border-t pt-3">
            {rows.map((row) => (
              <PartProgressRow key={row.part} row={row} />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={resettable.length === 0}
            onClick={() => setConfirming(true)}
          >
            Làm lại từ đầu
          </Button>
          <Button
            type="button"
            className="flex-1"
            disabled={selected.size === 0}
            onClick={() => onStart(sortedSelected)}
          >
            {selected.size === 0 ? 'Chọn ít nhất một Part' : `Bắt đầu · ${countQuestions(selected)} câu`}
          </Button>
        </div>
      </section>

      <VocabConfirmDialog
        open={confirming}
        title="Làm lại từ đầu?"
        description={`Xoá tiến độ Luyện tập của Part ${resettable.join(', ')} để làm lại từ câu đầu. Các lượt Thi thử đã nộp không bị ảnh hưởng.`}
        confirmLabel="Làm lại"
        onConfirm={() => reset(resettable)}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
