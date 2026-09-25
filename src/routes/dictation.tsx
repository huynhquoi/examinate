/**
 * `/dictation` — luyện nghe điền từ: chọn đề (chỉ đề có phần nghe, qua thanh tag +
 * tìm + phân trang DÙNG CHUNG `/practice`, phase 02 Key Insight #5) → chọn đoạn
 * Listening (Part 1-4) → nghe (`<audio controls>`, tua/dừng/nghe lại thoải mái, kèm
 * ảnh nếu có — chủ yếu Part 1) → điền từ bị đục khỏi `markedText` → Nộp bài → xem
 * kết quả (phase 04 — bỏ hẳn nút "Kiểm tra" giữa chừng, xem `use-dictation-flow.ts`).
 *
 * Hub (tag/tìm/phân trang) tải qua `usePracticeHubPage({ listeningOnly: true })` —
 * GỌI TRỰC TIẾP ở route này (cùng kiến trúc `routes/practice.tsx`), KHÔNG qua
 * `use-dictation-flow.ts` (hook đó giờ chỉ lo đề đang xem + đoạn, xem doc-comment ở
 * đó). State tag/q/page ở đây KHÔNG qua URL (khác `/practice`) — `/dictation` chưa
 * cần bookmark theo bộ lọc, giữ state cục bộ là đủ.
 *
 * `usePracticeHubPage` phục hồi token chết TẠI CHỖ (hiện `IdentifyForm`) — LỆCH với
 * quy ước của route này (Red Team #12, `use-dictation-flow.ts`: 403 → quên token +
 * chuyển hẳn về `/`). Effect bên dưới chặn đúng một nhánh đó: `status ===
 * 'need-identify'` → điều hướng về `/` thay vì để `usePracticeHubPage` tự vẽ form.
 *
 * TabBar "Luyện nghe" / "Lịch sử" (phase 04, Architecture) chỉ hiện ở màn hub —
 * "Lịch sử" điều hướng sang `/dictation/history` (route RIÊNG, xem
 * `routes/dictation-history.tsx`).
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PageHeader } from '@/components/page-header'
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationExamPicker } from '@/features/dictation/components/dictation-exam-picker'
import { DictationGroupPicker } from '@/features/dictation/components/dictation-group-picker'
import { DictationPlayer } from '@/features/dictation/components/dictation-player'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { DictationTabBar } from '@/features/dictation/components/dictation-tab-bar'
import { useDictationFlow } from '@/features/dictation/use-dictation-flow'
import { usePracticeHubPage } from '@/features/practice/use-practice-hub-page'

const SEARCH_DEBOUNCE_MS = 300

export function Dictation() {
  const { examId: urlExamId } = useParams()
  const navigate = useNavigate()
  const flow = useDictationFlow(urlExamId)
  const { screen } = flow

  const [tagId, setTagId] = useState<string | null>(null)
  const [queryInput, setQueryInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [queryInput])

  const hubPage = usePracticeHubPage({ tagId, q: query, page, listeningOnly: true })
  const { state: hubState } = hubPage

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

  // Nhãn động breadcrumb (`/dictation/:examId` → tên đề) — chỉ những màn hình gắn
  // với một đề cụ thể mới có; `hub`/`loading`/`error` thì không.
  useBreadcrumbLabel(
    screen.kind === 'groups' || screen.kind === 'doing' || screen.kind === 'result'
      ? screen.examTitle
      : undefined,
  )

  if (screen.kind === 'loading') {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
        <p className="text-muted-foreground text-sm">Đang tải…</p>
      </div>
    )
  }

  if (screen.kind === 'error') {
    return (
      <div className="w-full">
        <Card className="border-destructive/40">
          <CardContent className="space-y-4 text-center">
            <p className="text-sm">{screen.message}</p>
            <div className="flex flex-wrap justify-center gap-4">
              {screen.retryable && (
                <Button type="button" onClick={flow.retry} disabled={flow.pending}>
                  Thử lại
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  navigate('/dictation')
                  flow.backToHub()
                }}
              >
                Quay lại danh sách đề
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (screen.kind === 'hub') {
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
            // CHỈ đổi URL — hiệu ứng deep-link của `useDictationFlow` (theo `:examId`)
            // là đường tải DUY NHẤT, cùng khuôn `/practice`. Gọi thêm một lối tải
            // riêng ở đây là hai chuỗi fetch song song, không huỷ lẫn nhau.
            onOpenExam={(examId) => navigate(`/dictation/${examId}`)}
          />
        )}
      </div>
    )
  }

  if (screen.kind === 'groups') {
    return (
      <div className="w-full space-y-4">
        <PageHeader
          title={screen.examTitle}
          back={{
            label: 'Đề khác',
            onClick: () => {
              navigate('/dictation')
              flow.backToHub()
            },
          }}
        />
        <DictationGroupPicker groups={screen.groups} onSelectGroup={(group) => flow.selectGroup(screen, group)} />
      </div>
    )
  }

  if (screen.kind === 'result') {
    return (
      <div className="w-full space-y-4">
        <PageHeader
          title={screen.examTitle}
          back={{ label: 'Chọn đoạn khác', onClick: () => flow.backToGroups(screen) }}
        />
        <DictationResultView result={screen.result} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => flow.retryGroup(screen)}>
            Làm lại
          </Button>
          <Button type="button" variant="outline" onClick={() => flow.backToGroups(screen)}>
            Chọn đoạn khác
          </Button>
        </div>
      </div>
    )
  }

  // screen.kind === 'doing'
  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={screen.examTitle}
        back={{ label: 'Chọn đoạn khác', onClick: () => flow.backToGroups(screen) }}
      />
      <DictationPlayer
        key={screen.group.id}
        group={screen.group}
        onAudioError={() => flow.refreshAudioUrls(screen.examId)}
      />
      <ClozeTranscript
        key={screen.group.id}
        markedText={screen.group.markedText}
        answers={screen.answers}
        onAnswerChange={flow.setAnswer}
      />
      {flow.submitError !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{flow.submitError}</p>
      )}
      <Button type="button" onClick={flow.submit} disabled={flow.pending}>
        {flow.pending ? 'Đang nộp…' : 'Nộp bài'}
      </Button>
    </div>
  )
}
