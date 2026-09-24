/**
 * Hub luyện tập (phase 02, viết lại) — thanh tag (chọn MỘT) + ô tìm trên cùng, lưới
 * thẻ đề, phân trang số 20 đề/trang SERVER-SIDE bên dưới. Bấm vào thẻ mới sang trang
 * đề riêng (`/practice/:examId`) — hub không còn hiện nút part nào trực tiếp.
 *
 * 4 thẻ/hàng ở màn rộng, thu về 2/hàng trên điện thoại (cùng tinh thần responsive đã
 * dùng ở trang thi — chật quá thì tên đề dài không đọc được).
 *
 * Presentational thuần: KHÔNG tự fetch, KHÔNG tự giữ tag/q/page — `routes/practice.tsx`
 * là nguồn sự thật (URL state qua `useSearchParams`, phase 02 Key Insight #4).
 */
import { Inbox } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import type { PracticeExamCard, PracticeTag } from '../practice-types'
import { ExamCard } from './exam-card'
import { ExamSearchInput } from './exam-search-input'
import { TagFilterBar } from './tag-filter-bar'

type Props = {
  studentName: string
  tags: PracticeTag[]
  exams: PracticeExamCard[]
  activeTagId: string | null
  onTagChange: (tagId: string | null) => void
  query: string
  onQueryChange: (query: string) => void
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onOpenExam: (examId: string) => void
}

export function PracticeHubView({
  studentName,
  tags,
  exams,
  activeTagId,
  onTagChange,
  query,
  onQueryChange,
  page,
  pageSize,
  total,
  onPageChange,
  onOpenExam,
}: Props) {
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Xin chào, <strong className="text-foreground">{studentName}</strong>. Chọn đề để luyện tập.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TagFilterBar tags={tags} activeTagId={activeTagId} onChange={onTagChange} />
        <ExamSearchInput value={query} onChange={onQueryChange} />
      </div>

      {exams.length === 0 && (
        <Card className="items-center gap-2 p-6 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">
            Không có đề nào khớp bộ lọc. Thử đổi tag hoặc từ khoá tìm.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {exams.map((exam) => (
          <ExamCard key={exam.id} exam={exam} onOpen={onOpenExam} />
        ))}
      </div>

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
