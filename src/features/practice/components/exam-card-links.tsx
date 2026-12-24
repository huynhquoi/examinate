import { Link } from 'react-router-dom'

type Props = { examId: string; historyCount: number; noteCount?: number }

const LINK_CLASS = 'text-muted-foreground hover:text-foreground hover:underline pointer-coarse:min-h-11 inline-flex items-center'

export function ExamCardLinks({ examId, historyCount, noteCount = 0 }: Props) {
  if (historyCount === 0 && noteCount === 0) return null

  return (
    <nav aria-label="Liên kết nhanh của đề" className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-medium">
      <Link to={`/practice/${examId}#lich-su`} className={LINK_CLASS}>
        Lịch sử ({historyCount})
      </Link>
      <Link to={`/practice/${examId}/wrong`} className={LINK_CLASS}>
        Câu sai
      </Link>
      {noteCount > 0 && (
        <Link to={`/vocab?exam=${examId}`} className={LINK_CLASS}>
          Ghi chú ({noteCount})
        </Link>
      )}
    </nav>
  )
}
