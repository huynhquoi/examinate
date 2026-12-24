import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { buildPracticeDoSearch } from '@/features/practice/practice-step-params'
import { PracticeHubView } from '@/features/practice/components/practice-hub-view'
import { usePracticeHubPage } from '@/features/practice/use-practice-hub-page'

const SEARCH_DEBOUNCE_MS = 300

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function Practice() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const tagId = searchParams.get('tag')
  const urlQuery = searchParams.get('q') ?? ''
  const pageParam = Number(searchParams.get('page'))
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1

  const [queryInput, setQueryInput] = useState(urlQuery)

  useEffect(() => setQueryInput(urlQuery), [urlQuery])

  useEffect(() => {
    if (queryInput === urlQuery) return
    const timer = setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (queryInput.length > 0) next.set('q', queryInput)
          else next.delete('q')
          next.set('page', '1')
          return next
        },
        { replace: true },
      )
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [queryInput])

  const hubPage = usePracticeHubPage({ tagId, q: urlQuery, page })
  const { state, identity } = hubPage

  useEffect(() => {
    if (state.status === 'ready' && state.exams.length === 0 && page > 1) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.set('page', '1')
          return next
        },
        { replace: true },
      )
    }
  }, [state, page, setSearchParams])

  const setTag = (nextTag: string | null) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (nextTag !== null) next.set('tag', nextTag)
      else next.delete('tag')
      next.set('page', '1')
      return next
    })

  const setPage = (nextPage: number) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('page', String(nextPage))
      return next
    })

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

  if (state.status === 'error') {
    return (
      <Centered>
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
      </Centered>
    )
  }

  return (
    <div className="w-full space-y-4">
      <PracticeHubView
        studentName={state.studentName}
        tags={state.tags}
        exams={state.exams}
        activeTagId={tagId}
        onTagChange={setTag}
        query={queryInput}
        onQueryChange={setQueryInput}
        page={state.page}
        pageSize={state.pageSize}
        total={state.total}
        onPageChange={setPage}
        onOpenExam={(examId) => navigate(`/practice/${examId}`)}
        onStartFullTest={(examId) => navigate(`/practice/${examId}/do${buildPracticeDoSearch(null, null)}`)}
      />
    </div>
  )
}
