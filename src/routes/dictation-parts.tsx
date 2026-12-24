import { useEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { DictationSegmentsView } from '@/features/dictation/components/dictation-segments-view'
import type { DictationSegment } from '@/features/dictation/dictation-types'
import { useDictationSegmentsPage } from '@/features/dictation/use-dictation-segments-page'

function parsePart(raw: string | null): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null
}

export function DictationPartsPage() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const part = parsePart(searchParams.get('part'))
  const unattemptedOnly = searchParams.get('todo') === '1'
  const pageParam = Number(searchParams.get('page'))
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1

  const state = useDictationSegmentsPage({ part, unattemptedOnly, page })

  useEffect(() => {
    if (state.status === 'need-identify') navigate('/', { replace: true })
  }, [state.status, navigate])

  useEffect(() => {
    if (state.status === 'ready' && state.segments.length === 0 && page > 1) {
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

  const update = (mutate: (next: URLSearchParams) => void) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      mutate(next)
      return next
    })

  const changePart = (nextPart: number | null) =>
    update((next) => {
      if (nextPart === null) next.delete('part')
      else next.set('part', String(nextPart))
      next.set('page', '1')
    })

  const changeUnattempted = (value: boolean) =>
    update((next) => {
      if (value) next.set('todo', '1')
      else next.delete('todo')
      next.set('page', '1')
    })

  // returnTo lets the result page send the learner back to this exact filter + page.
  const openSegment = (s: DictationSegment) =>
    navigate(`/dictation/${s.examId}/${s.groupId}`, { state: { returnTo: `${pathname}${search}` } })

  if (state.status === 'loading' || state.status === 'need-identify') {
    return (
      <div className="flex min-h-[40vh] w-full items-center justify-center p-6">
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      </div>
    )
  }

  if (state.status === 'error') {
    return <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
  }

  return (
    <DictationSegmentsView
      segments={state.segments}
      part={part}
      unattemptedOnly={unattemptedOnly}
      onPartChange={changePart}
      onUnattemptedChange={changeUnattempted}
      page={state.page}
      pageSize={state.pageSize}
      total={state.total}
      onPageChange={(p) => update((next) => next.set('page', String(p)))}
      onOpen={openSegment}
    />
  )
}
