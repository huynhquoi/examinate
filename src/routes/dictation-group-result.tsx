import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { useSessionUserId } from '@/features/auth/use-session'
import { DictationMediaCard, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import { readReturnTo } from '@/features/dictation/dictation-return-to'
import type { DictationResult } from '@/features/dictation/dictation-types'

type LocationState = { groupId: string; userId: string; result: DictationResult }

function isLocationState(value: unknown): value is LocationState {
  const state = value as Partial<LocationState> | null
  return (
    typeof state === 'object' &&
    state !== null &&
    typeof state.groupId === 'string' &&
    typeof state.result === 'object' &&
    state.result !== null
  )
}

export function DictationGroupResult() {
  const { groupId = '' } = useParams()
  const { examId, examTitle, groups, refreshAudioUrls } = useDictationExamOutlet()
  const navigate = useNavigate()
  const location = useLocation()
  const userId = useSessionUserId()

  // Router state outlives a sign-out: the next person on this tab must not see it.
  if (!isLocationState(location.state) || location.state.groupId !== groupId || location.state.userId !== userId) {
    return <Navigate to={`/dictation/${examId}`} replace />
  }
  const { result } = location.state
  const returnTo = readReturnTo(location.state)
  const group = groups.find((g) => g.id === groupId)
  const onMediaError = () => refreshAudioUrls(examId)

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationPlayer audioPath={group?.audioPath ?? null} onAudioError={onMediaError} />
      <DictationMediaCard imagePath={group?.imagePath ?? null} onImageError={onMediaError}>
        <DictationResultView result={result} source={{ examId, groupId }} />
      </DictationMediaCard>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => navigate(`/dictation/${examId}/${groupId}`, { state: { returnTo } })}>
          Làm lại
        </Button>
        <Button type="button" variant="outline" onClick={() => navigate(returnTo ?? `/dictation/${examId}`)}>
          Chọn đoạn khác
        </Button>
      </div>
    </div>
  )
}
