import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import { DictationGroupPicker } from '@/features/dictation/components/dictation-group-picker'
import type { DictationGroup } from '@/features/dictation/dictation-types'
import { useDictationExamProgress } from '@/features/dictation/use-dictation-exam-progress'

export function DictationExamGroups() {
  const navigate = useNavigate()
  const { examId, examTitle, groups } = useDictationExamOutlet()
  const progress = useDictationExamProgress(examId)

  const openGroup = (group: DictationGroup) => {
    navigate(`/dictation/${examId}/${group.id}`)
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationGroupPicker groups={groups} progress={progress} onSelectGroup={openGroup} />
    </div>
  )
}
