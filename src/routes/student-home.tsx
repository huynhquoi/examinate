import { useMemo } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { HomeExamShelves } from '@/features/home/components/home-exam-shelves'
import { HomeHeroCard } from '@/features/home/components/home-hero-card'
import { HomeQuickLinks } from '@/features/home/components/home-quick-links'
import { HomeStatsCard } from '@/features/home/components/home-stats-card'
import { HomeVocabReviewCard } from '@/features/home/components/home-vocab-review-card'
import { HomeWelcomeCard } from '@/features/home/components/home-welcome-card'
import { describeWelcomeAction } from '@/features/home/latest-practice'
import type { StudentHome as StudentHomeData } from '@/features/home/student-home-api'
import { useStudentHome } from '@/features/home/use-student-home'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { summarizeExamProgress } from '@/features/practice/exam-progress'
import { usePracticeHistoryList } from '@/features/practice/use-practice-history'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

// Mounted only once the home payload loaded, so the history fetch always uses the current token.
function HomeContent({ home }: { home: StudentHomeData }) {
  const navigate = useNavigate()
  const history = usePracticeHistoryList(null)
  const progress = useMemo(
    () => (history.status === 'ready' ? summarizeExamProgress(history.attempts) : null),
    [history],
  )

  return (
    <div className="w-full space-y-8">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <HomeWelcomeCard
          studentName={home.studentName}
          action={describeWelcomeAction(home.latestAttempt)}
          className="md:col-span-2 xl:order-3 xl:col-span-1"
        />
        <HomeHeroCard />
        <HomeStatsCard stats={home.stats} />
        {typeof home.stats.vocabDue === 'number' && (
          <HomeVocabReviewCard due={home.stats.vocabDue} className="md:col-span-2 xl:order-4 xl:col-span-3" />
        )}
      </div>
      <HomeQuickLinks />
      <HomeExamShelves
        shelves={home.shelves}
        progress={progress}
        onOpenExam={(examId) => navigate(`/practice/${examId}`)}
      />
    </div>
  )
}

export function StudentHome() {
  const { state, identity } = useStudentHome()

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
        <div className="flex justify-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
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

  return <HomeContent home={state.home} />
}
