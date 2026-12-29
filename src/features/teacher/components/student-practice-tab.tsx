import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NumericPagination } from '@/components/numeric-pagination'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { PracticeWeakQuestionsTable } from './practice-weak-questions-table'
import { usePracticeHistoryPage, usePracticeStudentExams } from '@/features/teacher/use-student-activity'
import { useIsAdmin, useManageBase } from '@/features/teacher/staff-role'
import { usePracticeWeakQuestions } from '@/features/teacher/use-practice-stats'
import { usePracticeDashboardOverview } from '@/features/teacher/use-practice-dashboard'

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const SELECT_FIELD = 'border-border h-9 rounded-lg border bg-transparent px-2 py-1 text-sm'
const PAGE_SIZE = 20

type Props = { studentId: string }

export function StudentPracticeTab({ studentId }: Props) {
  const base = useManageBase()
  const navigate = useNavigate()
  const [historyFilter, setHistoryFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [weakExamId, setWeakExamId] = useState<string | null>(null)

  const practicedExams = usePracticeStudentExams(studentId)
  const overview = usePracticeDashboardOverview()
  const isAdmin = useIsAdmin()
  // Teachers get no exam rows back, so the hint would always show for them.
  const noVisibleExam = isAdmin && overview.data !== undefined && overview.data.every((r) => r.is_disabled)
  const history = usePracticeHistoryPage(
    studentId,
    historyFilter === 'all' ? null : historyFilter,
    page,
  )

  const effectiveWeakExamId = weakExamId ?? practicedExams.data?.[0]?.examId ?? null
  const weak = usePracticeWeakQuestions(studentId, effectiveWeakExamId, effectiveWeakExamId !== null)

  return (
    <div className="space-y-4">
      {history.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {history.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {errMsg(history.error, 'Không tải được lịch sử luyện tập.')}
        </p>
      )}

      {history.data && history.data.attempts.length === 0 && historyFilter === 'all' && (
        <Card className="py-6">
          <CardContent className="space-y-2 px-6 text-center">
            <p className="text-sm font-medium">Em này chưa luyện tập lần nào.</p>
            {noVisibleExam && (
              <p className="text-muted-foreground text-sm">
                Chưa có đề nào đang hiện nên em ấy chưa luyện được.{' '}
                <Link to="/admin/exams" className="font-medium underline">
                  Hiện một đề
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {history.data && !(history.data.attempts.length === 0 && historyFilter === 'all') && (
        <>
          <Label className="flex items-center gap-2 text-sm font-normal">
            <span className="text-muted-foreground">Lịch sử — đề:</span>
            <select
              value={historyFilter}
              onChange={(e) => {
                setHistoryFilter(e.target.value)
                setPage(1)
              }}
              className={SELECT_FIELD}
            >
              <option value="all">Tất cả</option>
              {(practicedExams.data ?? []).map((e) => (
                <option key={e.examId} value={e.examId}>
                  {e.examTitle}
                </option>
              ))}
            </select>
          </Label>

          <PracticeHistoryTable
            attempts={history.data.attempts}
            onSelect={(attemptId) => navigate(`${base}/students/${studentId}/practice/${attemptId}`)}
          />
          <NumericPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={history.data.total}
            onPageChange={setPage}
          />
        </>
      )}

      {(practicedExams.data ?? []).length > 0 && (
        <>
          <Label className="flex items-center gap-2 text-sm font-normal">
            <span className="text-muted-foreground">Câu hay sai — đề:</span>
            <select
              value={effectiveWeakExamId ?? ''}
              onChange={(e) => setWeakExamId(e.target.value)}
              className={SELECT_FIELD}
            >
              {(practicedExams.data ?? []).map((e) => (
                <option key={e.examId} value={e.examId}>
                  {e.examTitle}
                </option>
              ))}
            </select>
          </Label>

          {weak.isError && (
            <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
              {errMsg(weak.error, 'Không tải được thống kê câu hay sai.')}
            </p>
          )}
          {weak.data && <PracticeWeakQuestionsTable stats={weak.data} />}
        </>
      )}
    </div>
  )
}
