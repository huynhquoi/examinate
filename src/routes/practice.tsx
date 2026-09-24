/**
 * `/practice` — hub luyện tập (phase 02, viết lại): thanh tag + ô tìm + lưới đề +
 * phân trang, TRẠNG THÁI SỐNG TRONG URL (`?tag=&q=&page=`) qua `useSearchParams` —
 * bookmark, back/forward trình duyệt phải khôi phục đúng bộ lọc (Key Insight #4).
 *
 * Bấm vào một thẻ đề → điều hướng sang `/practice/:examId` (route RIÊNG, MỚI —
 * `routes/practice-exam.tsx`). Hub không còn giữ trạng thái "đang xem đề nào" nữa —
 * đó là lý do route đề tách hẳn, tự tải theo `examId` (Key Insight #2).
 *
 * KHÔNG có TanStack Query ở đây (CLAUDE.md §7) — `fetch` thuần qua
 * `use-practice-hub-page.ts`. `verify:student-bundle` canh việc này.
 */
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { IdentifyForm } from '@/features/practice/components/identify-form'
import { PracticeHubView } from '@/features/practice/components/practice-hub-view'
import { usePracticeHubPage } from '@/features/practice/use-practice-hub-page'

/** Gõ tìm → chờ 300ms không gõ thêm mới đổi URL (Requirements: "Ô tìm debounce 300ms"). */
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

  // Ô tìm gõ tức thì (mượt), URL chỉ đổi sau debounce — tránh bắn một request mỗi
  // phím gõ (Non-functional: hub ≤ 2 round-trip DB/lời gọi).
  const [queryInput, setQueryInput] = useState(urlQuery)

  // Đồng bộ NGƯỢC: URL đổi từ bên ngoài (back/forward trình duyệt) → ô tìm hiện lại
  // đúng giá trị đã lưu trong lịch sử.
  useEffect(() => setQueryInput(urlQuery), [urlQuery])

  useEffect(() => {
    if (queryInput === urlQuery) return
    const timer = setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (queryInput.length > 0) next.set('q', queryInput)
          else next.delete('q')
          next.set('page', '1') // đổi q → về trang 1 (Key Insight #4)
          return next
        },
        { replace: true },
      )
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [queryInput])

  const hubPage = usePracticeHubPage({ tagId, q: urlQuery, page })
  const { state, identity } = hubPage

  // Trang vượt `total` (rỗng mà page > 1) → thay URL về page 1 (Requirements).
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
      />
    </div>
  )
}
