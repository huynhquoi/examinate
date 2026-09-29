/**
 * `/dictation/:examId/:groupId/result` — kết quả một lượt VỪA NỘP. `result` đi qua
 * `location.state` (phase 02, plan.md "Trục chung" #2: chỉ kết quả ĐÃ NỘP mới qua
 * state — không phải session đang làm), gắn kèm `groupId` để đối chiếu.
 *
 * Mở thẳng URL này (bookmark, gõ tay, tab mới — không qua `navigate` từ trang làm bài)
 * → không có `location.state` → `<Navigate/>` về index. F5 và Back/Forward thì VẪN hiện
 * lại kết quả: react-router giữ `location.state` trong `history.state` qua reload. Route này KHÔNG phải
 * "trang làm bài" (plan.md "Trục chung" #3 liệt kê rõ: chỉ `/practice/:examId/do` và
 * `/dictation/:examId/:groupId`) nên KHÔNG gắn `useLeaveAttemptGuard` — rời tự do.
 */
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import type { DictationResult } from '@/features/dictation/dictation-types'

type LocationState = { groupId: string; result: DictationResult }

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
  const { examId, examTitle } = useDictationExamOutlet()
  const navigate = useNavigate()
  const location = useLocation()

  if (!isLocationState(location.state) || location.state.groupId !== groupId) {
    return <Navigate to={`/dictation/${examId}`} replace />
  }
  const { result } = location.state

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationResultView result={result} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => navigate(`/dictation/${examId}/${groupId}`)}>
          Làm lại
        </Button>
        <Button type="button" variant="outline" onClick={() => navigate(`/dictation/${examId}`)}>
          Chọn đoạn khác
        </Button>
      </div>
    </div>
  )
}
