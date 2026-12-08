import { Loader2 } from 'lucide-react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import type { PracticeExamOutletContext } from '@/features/practice/practice-exam-outlet-context'
import { usePracticeExamPage } from '@/features/practice/use-practice-exam-page'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function PracticeExamPage() {
  const { examId = '' } = useParams()
  const navigate = useNavigate()
  const { state, identity } = usePracticeExamPage(examId)

  useBreadcrumbLabel(state.status === 'ready' ? state.exam.title : undefined)

  const backToHub = () => navigate('/practice')

  if (state.status === 'need-identify') {
    return (
      <Centered>
        <IdentifyForm
          onSubmit={identity.submitName}
          submitting={identity.submitting}
          rejected={identity.rejected}
          failed={identity.failed}
          onRetry={identity.retry}
        />
      </Centered>
    )
  }

  if (state.status === 'loading') {
    return (
      <Centered>
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          <p className="text-muted-foreground text-sm">Đang tải…</p>
        </div>
      </Centered>
    )
  }

  if (state.status === 'unavailable') {
    return (
      <Centered>
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">Đề không còn mở.</p>
            <Button type="button" variant="outline" onClick={backToHub}>
              Quay lại danh sách đề
            </Button>
          </CardContent>
        </Card>
      </Centered>
    )
  }

  if (state.status === 'error') {
    return (
      <Centered>
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
      </Centered>
    )
  }

  const context: PracticeExamOutletContext = { exam: state.exam, identityToken: identity.token as string }
  return <Outlet context={context} />
}
