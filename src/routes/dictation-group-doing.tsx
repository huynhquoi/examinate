import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { MediaScrollPanel } from '@/components/media-scroll-panel'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationImage, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import type { DictationGroup, DictationResult } from '@/features/dictation/dictation-types'
import { useDictationGroupAttempt } from '@/features/dictation/use-dictation-group-attempt'

type AttemptProps = {
  examId: string
  examTitle: string
  identityToken: string
  group: DictationGroup
  onAudioError: () => void
}

function DictationGroupAttempt({ examId, examTitle, identityToken, group, onAudioError }: AttemptProps) {
  const navigate = useNavigate()
  const { allowLeave, dialogProps } = useLeaveAttemptGuard()

  const attempt = useDictationGroupAttempt(identityToken, examId, group, (result: DictationResult) => {
    allowLeave()
    navigate(`/dictation/${examId}/${group.id}/result`, {
      replace: true,
      state: { groupId: group.id, result },
    })
  })

  const cloze = (
    <ClozeTranscript markedText={group.markedText} answers={attempt.answers} onAnswerChange={attempt.setAnswer} />
  )

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationPlayer group={group} onAudioError={onAudioError} />
      <div className="border-border bg-card rounded-xl border-[1.5px] p-4">
        {group.imagePath === null ? (
          cloze
        ) : (
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            <MediaScrollPanel className="md:sticky md:top-4">
              <DictationImage imagePath={group.imagePath} onError={onAudioError} />
            </MediaScrollPanel>
            <div className="min-w-0">{cloze}</div>
          </div>
        )}
      </div>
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
  const { examId, examTitle, groups, identityToken, refreshAudioUrls } = useDictationExamOutlet()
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
      identityToken={identityToken}
      group={group}
      onAudioError={() => refreshAudioUrls(examId)}
    />
  )
}
