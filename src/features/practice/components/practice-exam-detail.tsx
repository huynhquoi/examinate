import { useState } from 'react'
import { TabBar } from '@/components/tab-bar'
import type { PracticeExamDetailData } from '../practice-exam-api'
import { useExamPartStats } from '../use-exam-part-stats'
import { ExamAnswersTab } from './exam-answers-tab'
import { ExamDetailHeader } from './exam-detail-header'
import { ExamInfoTab } from './exam-info-tab'
import { ExamNeighborLinks } from './exam-neighbor-links'
import { useExamModeDialog } from './use-exam-mode-dialog'

const TOP_TABS = ['Thông tin đề', 'Đáp án/transcript']

type Props = {
  exam: PracticeExamDetailData
  identityToken: string
}

export function PracticeExamDetail({ exam, identityToken }: Props) {
  const [tab, setTab] = useState(0)
  const { openMode, modeDialog } = useExamModeDialog()
  const partStats = useExamPartStats(identityToken, exam.id)

  return (
    <div className="w-full space-y-4">
      <ExamDetailHeader exam={exam} stats={partStats} />

      <TabBar tabs={TOP_TABS} active={tab} onChange={setTab} />

      {tab === 0 && (
        <ExamInfoTab
          examId={exam.id}
          parts={exam.parts}
          onOpenMode={(tab) => openMode(exam, tab)}
          partStats={partStats}
        />
      )}

      {tab === 1 && <ExamAnswersTab identityToken={identityToken} examId={exam.id} />}

      <ExamNeighborLinks neighbors={exam.neighbors} />

      {modeDialog}
    </div>
  )
}
