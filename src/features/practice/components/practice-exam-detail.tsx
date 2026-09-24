/**
 * Trang đề (phase 02, "ảnh 3") — header (chip tag, tiêu đề, thời lượng/part/số câu)
 * + TabBar trên cùng "Thông tin đề" / "Đáp án/transcript". KHÔNG số người đã luyện
 * (Key Insight B4), KHÔNG Thảo luận.
 *
 * `ExamAnswersTab` chỉ mount khi tab đang mở (điều kiện `tab === 1` dưới) — đó CHÍNH
 * là cơ chế "tải lười" (Requirements): component đó gọi API trong effect lúc mount,
 * không mount thì không gọi.
 *
 * React Router KHÔNG remount trang này khi HS mở đề này rồi mở đề khác (route giữ
 * nguyên `/practice/:examId`, chỉ `examId` đổi) — `useEffect` dưới đây reset `tab`
 * mỗi khi `exam.id` đổi (cùng lý do reset ở `results.tsx`, P3).
 */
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
  /** Đang gọi `practice-start` cho full test (phase 03: nút gọi thẳng, không qua
   *  `PartPicker` nên cần tự hiện trạng thái đang chờ ở đây). */
  starting: boolean
  onPracticeParts: (parts: number[]) => void
  onPracticeFullTest: () => void
  onBack: () => void
}

export function PracticeExamDetail({
  exam,
  identityToken,
  starting,
  onPracticeParts,
  onPracticeFullTest,
  onBack,
}: Props) {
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
        <ExamInfoTab
          exam={exam}
          starting={starting}
          onPracticeParts={onPracticeParts}
          onPracticeFullTest={onPracticeFullTest}
        />
      )}

      {tab === 1 && <ExamAnswersTab identityToken={identityToken} examId={exam.id} />}
    </div>
  )
}
