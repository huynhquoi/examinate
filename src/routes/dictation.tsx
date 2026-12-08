import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DictationExamPicker } from '@/features/dictation/components/dictation-exam-picker'
import { DictationTabBar } from '@/features/dictation/components/dictation-tab-bar'
import { usePracticeHubPage } from '@/features/practice/use-practice-hub-page'

const SEARCH_DEBOUNCE_MS = 300

export function DictationHub() {
  const navigate = useNavigate()

  const [tagId, setTagId] = useState<string | null>(null)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [queryInput])

  const { state: hubState } = usePracticeHubPage({ tagId, q: query, page, listeningOnly: true })

  useEffect(() => {
    if (hubState.status === 'need-identify') navigate('/', { replace: true })
  }, [hubState.status, navigate])

  const changeTag = (next: string | null) => {
    setTagId(next)
    setPage(1)
  }
  const changeQuery = (next: string) => {
    setQueryInput(next)
    setPage(1)
  }

  return (
    <div className="w-full space-y-4">
      <h1 className="text-xl font-bold">Luyện nghe điền từ</h1>
      <DictationTabBar onOpenHistory={() => navigate('/dictation/history')} />

      {hubState.status === 'loading' || hubState.status === 'need-identify' ? (
        <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
          <p className="text-muted-foreground text-sm">Đang tải…</p>
        </div>
      ) : hubState.status === 'error' ? (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{hubState.message}</p>
      ) : (
        <DictationExamPicker
          tags={hubState.tags}
          exams={hubState.exams}
          activeTagId={tagId}
          onTagChange={changeTag}
          query={queryInput}
          onQueryChange={changeQuery}
          page={hubState.page}
          pageSize={hubState.pageSize}
          total={hubState.total}
          onPageChange={setPage}
          onOpenExam={(examId) => navigate(`/dictation/${examId}`)}
        />
      )}
    </div>
  )
}
