import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { DictationExamOutletContext } from '@/features/dictation/dictation-exam-outlet-context'
import { useDictationExam } from '@/features/dictation/use-dictation-exam'

export function DictationExamLayout() {
  const { examId = '' } = useParams()
  const navigate = useNavigate()
  const { state, examTitle, groups, identityToken, retry, refreshAudioUrls } = useDictationExam(examId)

  useBreadcrumbLabel(state.status === 'ready' ? examTitle : undefined)

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="w-full">
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">{state.message}</p>
            <div className="flex flex-wrap justify-center gap-4">
              {state.retryable && (
                <Button type="button" onClick={retry}>
                  Thử lại
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => navigate('/dictation')}>
                Quay lại danh sách đề
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (identityToken === null) {
    return null
  }

  const outletContext: DictationExamOutletContext = {
    examId,
    examTitle,
    groups,
    identityToken,
    refreshAudioUrls,
  }

  return <Outlet context={outletContext} />
}
