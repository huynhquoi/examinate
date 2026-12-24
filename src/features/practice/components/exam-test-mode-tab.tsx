import { Clock, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import { canStartFullTest, countQuestions } from '../exam-capabilities'
import type { PracticeExamCard } from '../practice-types'
import { PartCheckboxGrid } from './part-checkbox-grid'

type Props = {
  exam: PracticeExamCard
  selected: Set<number>
  onSelectedChange: (next: Set<number>) => void
  onStartFull: () => void
  onStartParts: (parts: number[]) => void
}

const SECTION_CLASS = 'bg-card border-border space-y-3 rounded-2xl border p-4'

export function ExamTestModeTab({ exam, selected, onSelectedChange, onStartFull, onStartParts }: Props) {
  const fullOk = canStartFullTest(exam)

  return (
    <div className="space-y-4">
      <section className={SECTION_CLASS}>
        <h3 className="font-semibold">Full test ({exam.questionCount} câu)</h3>
        <p className="text-muted-foreground text-sm">Làm trọn đề như thi thật, có điểm quy đổi cuối bài.</p>
        <div className="text-muted-foreground flex flex-wrap gap-2 text-xs font-medium">
          <span className="bg-muted inline-flex items-center gap-1 rounded-full px-2.5 py-1">
            <Clock aria-hidden className="size-3.5" />
            {FULL_TEST_SECONDS / 60} phút
          </span>
          <span className="bg-muted inline-flex items-center gap-1 rounded-full px-2.5 py-1">
            <FileText aria-hidden className="size-3.5" />
            {exam.questionCount} câu
          </span>
        </div>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
          <li>{exam.questionCount} câu (Nghe + Đọc)</li>
          <li>Đồng hồ {FULL_TEST_SECONDS / 60} phút chạy liên tục, hết giờ tự nộp</li>
          <li>Audio tự phát theo thứ tự, không tua lại được</li>
          <li>F5 hoặc đóng tab: mất đáp án đang làm, nhưng đồng hồ vẫn chạy</li>
        </ul>
        {!fullOk && (
          <p className="text-muted-foreground text-sm">
            Đề này thiếu phần Nghe hoặc phần Đọc, không đủ để làm full test.
          </p>
        )}
        <Button type="button" className="w-full" disabled={!fullOk} onClick={onStartFull}>
          Bắt đầu
        </Button>
      </section>

      <section className={SECTION_CLASS}>
        <h3 className="font-semibold">Thi theo Part</h3>
        <PartCheckboxGrid exam={exam} selected={selected} onChange={onSelectedChange} />
        <Button
          type="button"
          className="w-full"
          disabled={selected.size === 0}
          onClick={() => onStartParts([...selected].sort((a, b) => a - b))}
        >
          {selected.size === 0 ? 'Chọn ít nhất một Part' : `Bắt đầu · ${countQuestions(selected)} câu`}
        </Button>
      </section>
    </div>
  )
}
