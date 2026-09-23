/**
 * Lịch sử luyện tập + câu hay sai nhất của MỘT học sinh. Phase 05.
 *
 * ─── HAI BỘ LỌC ĐỀ RIÊNG, KHÔNG DÙNG CHUNG ──────────────────────────────────
 *
 * Bảng lịch sử cho phép "Tất cả" — nó không gộp gì theo `question_no` nên xem chéo đề
 * là an toàn. Bảng câu-hay-sai thì KHÔNG: `practice_weak_questions` gộp theo
 * `(question_no, part)`, và `question_no` là số CỐ ĐỊNH theo cấu trúc TOEIC (Part 5
 * luôn 101-130 ở MỌI đề, CLAUDE.md §3) — gọi không kèm đề là gộp "câu 101 đề A" và
 * "câu 101 đề B" thành một dòng (ghi chú review M2 của phase 01). Nên bộ lọc của
 * bảng đó KHÔNG có lựa chọn "Tất cả", chỉ có từng đề cụ thể, mặc định đề GẦN NHẤT em
 * ấy đã luyện.
 *
 * KHÔNG có trang "chi tiết bài của một HS" nào khác dẫn tới đây ngoài `/teacher/students`
 * (HANDOFF §4 mục 49 nói về trang xem chi tiết một BÀI THI, khác phạm vi — trang này là
 * thống kê luyện tập, do phase 05 định nghĩa).
 */
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { PracticeWeakQuestionsTable } from '@/features/teacher/components/practice-weak-questions-table'
import { usePracticeHistory, usePracticeWeakQuestions } from '@/features/teacher/use-practice-stats'
import { useStudents } from '@/features/teacher/use-students'
import { PageHeader } from '@/components/page-header'

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const SELECT_FIELD =
  'border-border h-9 rounded-lg border bg-transparent px-2 py-1 text-sm'

export function TeacherStudentPractice() {
  const { studentId } = useParams<{ studentId: string }>()
  const students = useStudents()
  const history = usePracticeHistory(studentId ?? null)
  const [historyFilter, setHistoryFilter] = useState('all')
  const [weakExamId, setWeakExamId] = useState<string | null>(null)

  const student = students.data?.find((s) => s.id === studentId)
  useBreadcrumbLabel(student?.full_name)

  // Đề em ấy ĐÃ luyện — practice_history đã order by started_at desc nên lần xuất
  // hiện ĐẦU TIÊN của mỗi exam_id chính là lần gần nhất.
  const practicedExams = useMemo(() => {
    const seen = new Map<string, string>()
    for (const row of history.data ?? []) {
      if (!seen.has(row.exam_id)) seen.set(row.exam_id, row.exam_title)
    }
    return [...seen.entries()].map(([examId, examTitle]) => ({ examId, examTitle }))
  }, [history.data])

  // Mặc định đề GẦN NHẤT, không phải "Tất cả" — xem ghi chú M2 ở đầu file.
  const effectiveWeakExamId = weakExamId ?? practicedExams[0]?.examId ?? null
  const hasSubmittedForWeakExam = (history.data ?? []).some(
    (r) => r.exam_id === effectiveWeakExamId && r.submitted_at !== null,
  )
  const weak = usePracticeWeakQuestions(studentId ?? null, effectiveWeakExamId, hasSubmittedForWeakExam)

  const filteredHistory = (history.data ?? []).filter(
    (r) => historyFilter === 'all' || r.exam_id === historyFilter,
  )

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={`${student?.full_name ?? 'Học sinh'} · Luyện tập`}
        back={{ label: 'Học sinh', to: '/teacher/students' }}
      />

      {history.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {history.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {errMsg(history.error, 'Không tải được lịch sử luyện tập.')}
        </p>
      )}

      {history.data && history.data.length === 0 && (
        <Card className="py-6">
          <CardContent className="space-y-2 px-6 text-center">
            <p className="text-sm font-medium">Em này chưa luyện tập lần nào.</p>
            <p className="text-muted-foreground text-sm">
              Đề phải được <strong>mở luyện tập</strong> thì em ấy mới luyện được.{' '}
              <Link to="/teacher/exams" className="font-medium underline">
                Mở luyện tập cho một đề
              </Link>
            </p>
          </CardContent>
        </Card>
      )}

      {history.data && history.data.length > 0 && (
        <>
          <Label className="flex items-center gap-2 text-sm font-normal">
            <span className="text-muted-foreground">Lịch sử — đề:</span>
            <select
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              className={SELECT_FIELD}
            >
              <option value="all">Tất cả</option>
              {practicedExams.map((e) => (
                <option key={e.examId} value={e.examId}>
                  {e.examTitle}
                </option>
              ))}
            </select>
          </Label>

          <PracticeHistoryTable attempts={filteredHistory} />

          <Label className="flex items-center gap-2 text-sm font-normal">
            <span className="text-muted-foreground">Câu hay sai — đề:</span>
            <select
              value={effectiveWeakExamId ?? ''}
              onChange={(e) => setWeakExamId(e.target.value)}
              className={SELECT_FIELD}
            >
              {practicedExams.map((e) => (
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
