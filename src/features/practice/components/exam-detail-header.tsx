import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import { canStartFullTest } from '../exam-capabilities'
import type { ExamPartStatsState } from '../use-exam-part-stats'
import type { PracticeExamCard } from '../practice-types'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <p className="text-muted-foreground text-xs">{label}</p>
        <p className="text-base font-semibold tabular-nums sm:text-lg">{value}</p>
      </CardContent>
    </Card>
  )
}

function attemptsLabel(stats: ExamPartStatsState): string {
  if (stats.status === 'loading') return '…'
  if (stats.status === 'error') return '—'
  return String(stats.stats.submittedAttempts)
}

export function ExamDetailHeader({ exam, stats }: { exam: PracticeExamCard; stats: ExamPartStatsState }) {
  const fullTest = canStartFullTest(exam)
    ? `${FULL_TEST_SECONDS / 60} phút`
    : exam.hasListening ? 'Thiếu phần Đọc' : 'Thiếu phần Nghe'

  return (
    <header className="space-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold wrap-break-word">{exam.title}</h1>
        {exam.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {exam.tags.map((tag) => (
              <Badge key={tag.id} variant="muted">
                {tag.name}
              </Badge>
            ))}
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Số câu" value={String(exam.questionCount)} />
        <Stat label="Full test" value={fullTest} />
        <Stat label="Lượt bạn đã nộp" value={attemptsLabel(stats)} />
      </div>
    </header>
  )
}
