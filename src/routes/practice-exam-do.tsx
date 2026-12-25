import { useCallback } from 'react'
import { Loader2 } from 'lucide-react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useSessionUserId } from '@/features/auth/use-session'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { PracticeDoingView } from '@/features/practice/components/practice-doing-view'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import type { PracticeResult } from '@/features/practice/practice-types'
import { usePracticeStartSession } from '@/features/practice/use-practice-start-session'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function PracticeExamDo() {
  const { examId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const search = searchParams.toString()
  const navigate = useNavigate()
  const userId = useSessionUserId()
  const { exam } = usePracticeExamOutlet()
  const sessionState = usePracticeStartSession(exam, search)
  const { allowLeave, dialogProps } = useLeaveAttemptGuard(sessionState.status === 'ready')

  const onSubmitted = useCallback(
    (result: PracticeResult) => {
      allowLeave()
      navigate(`/practice/${examId}/result`, { replace: true, state: { examId, result, userId } })
    },
    [allowLeave, navigate, examId, userId],
  )

  let content: React.ReactNode = null

  if (sessionState.status === 'invalid') {
    return <Navigate to={`/practice/${examId}`} replace />
  }

  if (sessionState.status === 'starting') {
    content = (
      <Centered>
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Đang bắt đầu…</p>
        </div>
      </Centered>
    )
  } else if (sessionState.status === 'error') {
    content = (
      <Centered>
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">{sessionState.message}</p>
            <Button type="button" variant="outline" onClick={sessionState.retry}>
              Thử lại
            </Button>
          </CardContent>
        </Card>
      </Centered>
    )
  } else {
    content = (
      <PracticeDoingView
        key={`${examId}:${search}`}
        screen={sessionState.input}
        onSubmitted={onSubmitted}
      />
    )
  }

  return (
    <>
      {content}
      <LeaveAttemptConfirmDialog {...dialogProps} />
    </>
  )
}
