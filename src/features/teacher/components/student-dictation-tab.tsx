/**
 * Tab "Dictation" của trang học viên GV `student-detail.tsx` (phase 05) — lịch sử
 * luyện nghe điền từ, phân trang 20/trang (RPC `dictation_history_page`).
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { NumericPagination } from '@/components/numeric-pagination'
import { DictationHistoryTable } from './dictation-history-table'
import { useDictationHistoryPage } from '@/features/teacher/use-student-activity'

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const PAGE_SIZE = 20

type Props = { studentId: string }

export function StudentDictationTab({ studentId }: Props) {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const history = useDictationHistoryPage(studentId, page)

  return (
    <div className="space-y-4">
      {history.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {history.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {errMsg(history.error, 'Không tải được lịch sử luyện nghe điền từ.')}
        </p>
      )}

      {history.data && (
        <>
          {/* `DictationHistoryTable` tự hiện trạng thái rỗng ("chưa luyện lần nào")
           *  khi `attempts` rỗng — không lặp lại phép kiểm đó ở đây. */}
          <DictationHistoryTable
            attempts={history.data.attempts}
            onSelect={(attemptId) => navigate(`/teacher/students/${studentId}/dictation/${attemptId}`)}
          />
          <NumericPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={history.data.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  )
}
