/**
 * Bảng điểm cả lớp + mở xem lại + thống kê câu sai. Phase 09.
 *
 * Điểm đọc THẲNG từ `exam_attempts` qua RLS (`useAttempts`) — nó là cột trên bảng đó,
 * không cần Edge Function. Chỉ thống kê phải đi qua RPC, vì nó cần `attempt_answers`
 * và `questions` (deny-all với `authenticated` — NEVER #2).
 */
import { Download, Eye, EyeOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { TabBar } from '@/components/tab-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PracticeExamSection } from '@/features/teacher/components/practice-exam-section'
import { QuestionStatsTable } from '@/features/teacher/components/question-stats-table'
import { ScoreTable } from '@/features/teacher/components/score-table'
import { UnlockReviewDialog } from '@/features/teacher/components/unlock-review-dialog'
import { buildResultsCsv, resultsCsvFileName } from '@/features/teacher/export-results-csv'
import { useAttempts, useExams } from '@/features/teacher/use-attempts'
import { useLockReview, useQuestionStats, useUnlockReview } from '@/features/teacher/use-results'

const TABS = ['Điểm thi thật', 'Luyện tập']

/**
 * Tải CSV. Blob + link tạm, không cần server.
 *
 * `type` để `text/csv;charset=utf-8` cho rõ ràng, nhưng thứ THẬT SỰ cứu tiếng Việt
 * trong Excel là BOM ở đầu nội dung — xem `export-results-csv.ts`.
 */
function downloadCsv(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function TeacherResults() {
  const { examId } = useParams<{ examId: string }>()
  const exams = useExams()
  const attempts = useAttempts(examId ?? null)
  const unlock = useUnlockReview(examId ?? null)
  const lock = useLockReview(examId ?? null)
  const [confirming, setConfirming] = useState(false)
  const [tab, setTab] = useState(0)

  // React Router KHÔNG remount component này khi GV điều hướng từ kết quả đề này sang
  // đề khác (chỉ param `examId` đổi) — thiếu effect này, tab "Luyện tập" đang chọn ở
  // đề A giữ nguyên khi mở đề B, hiện nhầm ngữ cảnh cho tới khi tự bấm lại tab.
  useEffect(() => setTab(0), [examId])

  const exam = exams.data?.find((e) => e.id === examId)
  const rows = attempts.data ?? []

  const submitted = useMemo(() => rows.filter((a) => a.status === 'submitted'), [rows])
  const lockedIds = useMemo(
    () => submitted.filter((a) => a.review_unlocked_at === null).map((a) => a.id),
    [submitted],
  )
  const unlockedIds = useMemo(
    () => submitted.filter((a) => a.review_unlocked_at !== null).map((a) => a.id),
    [submitted],
  )
  const notSubmittedCount = rows.length - submitted.length

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Link
            to={`/teacher/exams/${examId}/attempts`}
            className="text-muted-foreground text-sm hover:underline"
          >
            ← Sinh link &amp; theo dõi
          </Link>
          <h1 className="text-lg font-semibold">Điểm — {exam?.title ?? 'Đề thi'}</h1>
        </div>
        <p className="text-muted-foreground text-sm">
          {submitted.length}/{rows.length} đã nộp
        </p>
      </div>

      <TabBar tabs={TABS} active={tab} onChange={setTab} />

      {tab === 0 && (
        <>
          {attempts.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
          {attempts.isError && (
            <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
              Không tải được bảng điểm. Tải lại trang.
            </p>
          )}

          {attempts.data && rows.length === 0 && (
            <Card className="py-6">
              <CardContent className="px-6 text-center text-sm">
                Chưa có lượt thi nào cho đề này.
              </CardContent>
            </Card>
          )}

          {rows.length > 0 && (
            <>
              <Card className="py-4">
                <CardContent className="flex flex-wrap items-center gap-3 px-4">
                  <Button
                    type="button"
                    disabled={lockedIds.length === 0}
                    onClick={() => setConfirming(true)}
                  >
                    <Eye />
                    {lockedIds.length === 0
                      ? 'Đã mở xem lại cho mọi bài đã nộp'
                      : `Mở xem lại cho ${lockedIds.length} bài`}
                  </Button>

                  {unlockedIds.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={lock.isPending}
                      onClick={() => lock.mutate(unlockedIds)}
                    >
                      <EyeOff />
                      {lock.isPending ? 'Đang đóng…' : `Đóng lại ${unlockedIds.length} bài`}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    className="ml-auto"
                    onClick={() =>
                      downloadCsv(
                        resultsCsvFileName(exam?.title ?? 'de-thi', new Date()),
                        buildResultsCsv(rows),
                      )
                    }
                  >
                    <Download />
                    Tải CSV
                  </Button>
                </CardContent>
              </Card>

              {(unlock.isError || lock.isError) && (
                <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
                  {(unlock.error ?? lock.error) instanceof Error
                    ? (unlock.error ?? lock.error)!.message
                    : 'Thao tác thất bại.'}
                </p>
              )}

              <ScoreTable rows={rows} />
              <StatsSection examId={examId ?? null} hasSubmitted={submitted.length > 0} />
            </>
          )}

          {confirming && (
            <UnlockReviewDialog
              submittedCount={lockedIds.length}
              notSubmittedCount={notSubmittedCount}
              pending={unlock.isPending}
              error={unlock.error instanceof Error ? unlock.error.message : null}
              onCancel={() => setConfirming(false)}
              onConfirm={() => unlock.mutate(lockedIds, { onSuccess: () => setConfirming(false) })}
            />
          )}
        </>
      )}

      {tab === 1 && <PracticeExamSection examId={examId ?? null} />}
    </div>
  )
}

/**
 * Tách riêng để `useQuestionStats` chỉ chạy khi ĐÃ CÓ người nộp.
 *
 * Gọi hook có điều kiện là vi phạm luật hook, nên điều kiện phải nằm ở biên component.
 */
function StatsSection({ examId, hasSubmitted }: { examId: string | null; hasSubmitted: boolean }) {
  const stats = useQuestionStats(examId, hasSubmitted)

  if (!hasSubmitted) return null
  if (stats.isError) {
    return (
      <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
        {stats.error instanceof Error ? stats.error.message : 'Không tải được thống kê.'}
      </p>
    )
  }
  if (!stats.data) return <p className="text-muted-foreground text-sm">Đang tính thống kê…</p>
  return <QuestionStatsTable stats={stats.data} />
}
