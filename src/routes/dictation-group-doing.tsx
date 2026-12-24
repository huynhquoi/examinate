import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { useSessionUserId } from '@/features/auth/use-session'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationMediaCard, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import { readReturnTo } from '@/features/dictation/dictation-return-to'
import type { DictationGroup, DictationResult } from '@/features/dictation/dictation-types'
import { useDictationGroupAttempt } from '@/features/dictation/use-dictation-group-attempt'

type AttemptProps = {
  examId: string
  examTitle: string
  group: DictationGroup
  onAudioError: () => void
}

function DictationGroupAttempt({ examId, examTitle, group, onAudioError }: AttemptProps) {
  const navigate = useNavigate()
  const userId = useSessionUserId()
  const returnTo = readReturnTo(useLocation().state)
  const { allowLeave, dialogProps } = useLeaveAttemptGuard()

  const attempt = useDictationGroupAttempt(examId, group, (result: DictationResult) => {
    allowLeave()
    navigate(`/dictation/${examId}/${group.id}/result`, {
      replace: true,
      state: { groupId: group.id, result, returnTo, userId },
    })
  })

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationPlayer audioPath={group.audioPath} onAudioError={onAudioError} />
      <DictationMediaCard imagePath={group.imagePath} onImageError={onAudioError}>
        <ClozeTranscript markedText={group.markedText} answers={attempt.answers} onAnswerChange={attempt.setAnswer} />
      </DictationMediaCard>
      {attempt.submitError !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{attempt.submitError}</p>
      )}
      <Button type="button" onClick={attempt.submit} disabled={attempt.pending}>
        {attempt.pending ? 'Đang nộp…' : 'Nộp bài'}
      </Button>
      <LeaveAttemptConfirmDialog {...dialogProps} />
    </div>
  )
}

export function DictationGroupDoing() {
  const { groupId = '' } = useParams()
  const { examId, examTitle, groups, refreshAudioUrls } = useDictationExamOutlet()
  const group = groups.find((g) => g.id === groupId)

  if (group === undefined) {
    return <Navigate to={`/dictation/${examId}`} replace />
  }

  return (
    <DictationGroupAttempt
      // Single key on this child remounts the whole attempt cleanly when the group changes.
      key={groupId}
      examId={examId}
      examTitle={examTitle}
      group={group}
      onAudioError={() => refreshAudioUrls(examId)}
    />
  )
}
