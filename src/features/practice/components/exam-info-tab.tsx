import { Pencil, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { ExamPartStatsState } from '../use-exam-part-stats'
import { ExamPartAccuracy } from './exam-part-accuracy'
import { ExamPracticeHistory } from './exam-practice-history'
import type { ModeTab } from './exam-mode-dialog'

type Props = {
  examId: string
  parts: number[]
  onOpenMode: (tab: ModeTab) => void
  partStats: ExamPartStatsState
}

export function ExamInfoTab({ examId, parts, onOpenMode, partStats }: Props) {
  return (
    <div className="space-y-6">
      <Card className="rounded-[20px]">
        <CardContent className="space-y-3">
          <h2 className="text-base font-semibold">Chọn chế độ</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="border-success-soft-foreground text-success-soft-foreground flex-1"
              onClick={() => onOpenMode('test')}
            >
              <Trophy aria-hidden />
              Thi thử
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-primary text-primary flex-1"
              onClick={() => onOpenMode('study')}
            >
              <Pencil aria-hidden />
              Luyện tập
            </Button>
          </div>
        </CardContent>
      </Card>

      <ExamPartAccuracy parts={parts} state={partStats} />

      <div id="lich-su" className="scroll-mt-4">
        <h2 className="mb-2 text-sm font-semibold">Kết quả làm bài của bạn</h2>
        <ExamPracticeHistory examId={examId} />
      </div>
    </div>
  )
}
