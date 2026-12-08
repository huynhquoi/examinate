import { useEffect, useState } from 'react'
import { TabBar } from '@/components/tab-bar'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/page-header'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import type { PracticeExamCard } from '../practice-types'
import { ExamAnswersTab } from './exam-answers-tab'
import { ExamInfoTab } from './exam-info-tab'

const TOP_TABS = ['Thông tin đề', 'Đáp án/transcript']

type Props = {
  exam: PracticeExamCard
  identityToken: string
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
  onBack: () => void
}

export function PracticeExamDetail({ exam, identityToken, onPracticeParts, onPracticeFullTest, onBack }: Props) {
  const [tab, setTab] = useState(0)

  useEffect(() => setTab(0), [exam.id])

  const meta = `${FULL_TEST_SECONDS / 60} phút · ${exam.parts.length} part · ${exam.questionCount} câu`

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={exam.title}
        meta={meta}
        back={{ label: 'Danh sách đề', onClick: onBack }}
        actions={
          exam.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {exam.tags.map((tag) => (
                <Badge key={tag.id} variant="muted">
                  {tag.name}
                </Badge>
              ))}
            </div>
          ) : undefined
        }
      />

      <TabBar tabs={TOP_TABS} active={tab} onChange={setTab} />

      {tab === 0 && (
        <ExamInfoTab exam={exam} onPracticeParts={onPracticeParts} onPracticeFullTest={onPracticeFullTest} />
      )}

      {tab === 1 && <ExamAnswersTab identityToken={identityToken} examId={exam.id} />}
    </div>
  )
}
