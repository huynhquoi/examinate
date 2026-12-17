import { Loader2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { DictationMediaCard, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { useDictationAttemptDetail } from '@/features/dictation/use-dictation-history'

export function DictationAttemptPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const navigate = useNavigate()
  const state = useDictationAttemptDetail(attemptId)

  useBreadcrumbLabel(state.status === 'ready' ? state.detail.examTitle : undefined)

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3 text-center">
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
          <button
            type="button"
            onClick={() => navigate('/dictation/history')}
            className="text-muted-foreground text-sm hover:underline"
          >
            ← Lịch sử
          </button>
        </div>
      </div>
    )
  }

  const { detail } = state

  return (
    <div className="w-full space-y-4">
      <PageHeader title={detail.examTitle} />
      <DictationPlayer audioPath={detail.audioPath} />
      <DictationMediaCard imagePath={detail.imagePath ?? null}>
        <DictationResultView
          result={detail}
          source={detail.examId && detail.groupId ? { examId: detail.examId, groupId: detail.groupId } : undefined}
        />
      </DictationMediaCard>
    </div>
  )
}
