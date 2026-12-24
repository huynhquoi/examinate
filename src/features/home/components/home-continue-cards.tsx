import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { studyScopeLabel } from '@/features/practice/exam-activity'
import type { StudySessionRow } from '@/features/practice/practice-history-types'
import { studyPath } from '../home-goals'

const CARD = 'border-border bg-card flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] p-4'
const BUTTON =
  'bg-primary text-primary-foreground inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold hover:opacity-90 pointer-coarse:min-h-11'

type Props = {
  session: StudySessionRow | null
  // undefined = the older student-home payload without vocabDue: hide the card.
  vocabDue: number | undefined
}

function StudyCard({ session }: { session: StudySessionRow | null }) {
  if (session === null) {
    return (
      <div className={CARD}>
        <p className="text-muted-foreground min-w-0 flex-1 text-sm">Chưa có bài Luyện tập nào đang dở.</p>
        <Link to="/practice" className={BUTTON}>
          Chọn đề
        </Link>
      </div>
    )
  }
  const fraction = session.total_count > 0 ? session.done_count / session.total_count : 0
  return (
    <div className={CARD}>
      <ProgressRing fraction={fraction} label={`${Math.round(fraction * 100)}% đã làm`}>
        {Math.round(fraction * 100)}%
      </ProgressRing>
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-semibold">{session.exam_title}</p>
        <p className="text-muted-foreground truncate text-xs">
          Luyện tập · {studyScopeLabel(session.parts)} · {session.done_count}/{session.total_count} câu
        </p>
      </div>
      <Link to={studyPath(session.exam_id, session.parts)} className={BUTTON}>
        Tiếp tục
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  )
}

export function HomeContinueCards({ session, vocabDue }: Props) {
  return (
    <section aria-labelledby="home-continue" className="w-full space-y-3">
      <h2 id="home-continue" className="text-lg font-bold">
        Tiếp tục học
      </h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <StudyCard session={session} />
        {vocabDue !== undefined && (
          <div className={CARD}>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">Ôn từ đến hạn</p>
              <p className="text-muted-foreground text-xs">
                {vocabDue > 0 ? `${vocabDue} từ đến hạn` : 'Không có từ đến hạn'}
              </p>
            </div>
            {vocabDue > 0 && (
              <Link to="/vocab/review" className={BUTTON}>
                Ôn ngay
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
