import { Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { countQuestions } from '../exam-capabilities'
import type { PracticeExamCard } from '../practice-types'
import { PartCheckboxGrid } from './part-checkbox-grid'

type Props = {
  exam: PracticeExamCard
  selected: Set<number>
  onSelectedChange: (next: Set<number>) => void
  onStart: (parts: number[]) => void
  // Optional slots supplied once study sessions exist: "x/y câu đã làm" + restart.
  progress?: { done: number; total: number }
  onReset?: () => void
}

export function StudyModeTab({ exam, selected, onSelectedChange, onStart, progress, onReset }: Props) {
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
          {progress !== undefined && (
            <span className="text-muted-foreground text-xs tabular-nums">
              {progress.done}/{progress.total} câu đã làm
            </span>
          )}
        </div>
        <PartCheckboxGrid exam={exam} selected={selected} onChange={onSelectedChange} />
        <div className="flex flex-wrap gap-2">
          {onReset && (
            <Button type="button" variant="outline" className="flex-1" onClick={onReset}>
              Làm lại từ đầu
            </Button>
          )}
          <Button
            type="button"
            className="flex-1"
            disabled={selected.size === 0}
            onClick={() => onStart([...selected].sort((a, b) => a - b))}
          >
            {selected.size === 0 ? 'Chọn ít nhất một Part' : `Bắt đầu · ${countQuestions(selected)} câu`}
          </Button>
        </div>
      </section>
    </div>
  )
}
