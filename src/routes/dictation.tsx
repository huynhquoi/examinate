/**
 * `/dictation` — hub luyện nghe điền từ: chọn đề (chỉ đề có phần nghe, qua thanh tag
 * + tìm + phân trang DÙNG CHUNG `/practice`) rồi điều hướng sang `/dictation/:examId`
 * (route RIÊNG — `routes/dictation-exam.tsx`, phase 02: route lồng nhau).
 *
 * Phase 02: KHÔNG còn giữ máy trạng thái `groups ↔ doing ↔ result` ở đây nữa (đã
 * chuyển hẳn sang `use-dictation-exam.ts` + 3 route con dưới `/dictation/:examId`,
 * hook trạng thái cũ ĐÃ XOÁ). Component này CHỈ còn lo trang hub, cùng kiến trúc
 * `routes/practice.tsx`.
 *
 * `usePracticeHubPage` phục hồi token chết TẠI CHỖ (hiện `IdentifyForm`) — LỆCH với
 * quy ước của route này (Red Team #12, xem `use-dictation-exam.ts`: 403 → quên token
 * + chuyển hẳn về `/`). Effect bên dưới chặn đúng một nhánh đó: `status ===
 * 'need-identify'` → điều hướng về `/` thay vì để `usePracticeHubPage` tự vẽ form.
 *
 * State tag/q/page KHÔNG qua URL (khác `/practice`) — `/dictation` chưa cần bookmark
 * theo bộ lọc, giữ state cục bộ là đủ. Mất bộ lọc khi bấm Back từ `/dictation/:examId`
 * là hệ quả CHẤP NHẬN ĐƯỢC (plan.md, "Quyết định đã chốt thêm" 2026-09-29) — hai route
 * là hai `Route` khác nhau nên Hub mount lại từ đầu, không cần xử lý gì thêm ở đây.
 *
 * TabBar "Luyện nghe" / "Lịch sử" — "Lịch sử" điều hướng sang `/dictation/history`
 * (route RIÊNG, xem `routes/dictation-history.tsx`).
 */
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

  // Token chết giữa lúc xem hub → chuyển hẳn về `/` (KHÔNG hiện form tại chỗ — xem
  // doc-comment đầu file, lệch có chủ đích với `/practice`).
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
