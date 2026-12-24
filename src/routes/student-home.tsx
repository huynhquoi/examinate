import { useMemo } from 'react'
import { Loader2 } from 'lucide-react'
import { HomeContinueCards } from '@/features/home/components/home-continue-cards'
import { HomeGreetingBanner } from '@/features/home/components/home-greeting-banner'
import { HomeGoalsTodayCard } from '@/features/home/components/home-goals-today-card'
import { HomeProgressCard, HomeProgressUnavailable } from '@/features/home/components/home-progress-card'
import { HomeQuickStartTiles } from '@/features/home/components/home-quick-start-tiles'
import { newestOpenSession, quickTargets } from '@/features/home/home-goals'
import type { StudentHome as StudentHomeData } from '@/features/home/student-home-api'
import { useStudentHome } from '@/features/home/use-student-home'
import { IdentifyForm } from '@/features/practice/components/identify-form'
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
  const history = usePracticeHistoryList(null)
  const sessions = useMemo(() => (history.status === 'ready' ? history.studySessions : []), [history])
  const openSession = useMemo(() => newestOpenSession(sessions), [sessions])
  const targets = useMemo(() => quickTargets(sessions, home.shelves), [sessions, home.shelves])

  return (
    <div className="w-full space-y-8">
      <HomeGreetingBanner studentName={home.studentName} streak={home.progress?.streak ?? null} />
      <HomeQuickStartTiles targets={targets} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {home.progress ? (
          <>
            <HomeProgressCard progress={home.progress} />
            <HomeGoalsTodayCard goals={home.progress.goalsToday} targets={targets} />
          </>
        ) : (
          <HomeProgressUnavailable />
        )}
      </div>
      <HomeContinueCards session={openSession} vocabDue={home.stats.vocabDue} />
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
