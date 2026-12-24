import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PracticeExamCard } from '@/features/practice/components/practice-exam-card'
import { useExamModeDialog } from '@/features/practice/components/use-exam-mode-dialog'
import { EMPTY_ACTIVITY, type ExamActivity } from '@/features/practice/exam-activity'
import type { PracticeExamCard as PracticeExamCardData } from '@/features/practice/practice-types'
import { TagFilterBar } from '@/features/practice/components/tag-filter-bar'
import type { ModeTab } from '@/features/practice/components/exam-mode-dialog'
import type { HomeShelf } from '../student-home-api'

type ShelfProps = {
  shelf: HomeShelf
  activities: Map<string, ExamActivity> | null
  onOpenMode: (exam: PracticeExamCardData, tab: ModeTab) => void
}

function ExamShelf({ shelf, activities, onOpenMode }: ShelfProps) {
  const title = shelf.tag?.name ?? 'Đề mới nhất'
  const moreTo = shelf.tag ? `/practice?tag=${shelf.tag.id}` : '/practice'

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 font-semibold">
          <span className="truncate">{title}</span>
          <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
            {shelf.total} đề
          </span>
        </h3>
        <Link
          to={moreTo}
          aria-label={`Xem tất cả đề ${title}`}
          className="text-primary-soft-foreground inline-flex shrink-0 items-center gap-1 text-sm font-medium hover:underline pointer-coarse:min-h-11"
        >
          Xem tất cả
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="flex snap-x gap-4 overflow-x-auto pb-3 max-sm:-mx-6 max-sm:px-6">
        {shelf.exams.map((exam) => (
          <div key={exam.id} className="w-72 shrink-0 snap-start sm:w-80">
            <PracticeExamCard
              exam={exam}
              activity={activities === null ? null : (activities.get(exam.id) ?? EMPTY_ACTIVITY)}
              onOpenMode={onOpenMode}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

type Props = {
  shelves: HomeShelf[]
  activities: Map<string, ExamActivity> | null
}

export function HomeExamShelves({ shelves, activities }: Props) {
  const { openMode, modeDialog } = useExamModeDialog()
  const [activeTagId, setActiveTagId] = useState<string | null>(null)
  const tags = shelves.flatMap((s) => (s.tag ? [s.tag] : []))
  const visible = activeTagId === null ? shelves : shelves.filter((s) => s.tag?.id === activeTagId)

  return (
    <section aria-labelledby="home-exam-shelves" className="w-full space-y-4">
      <h2 id="home-exam-shelves" className="text-lg font-bold">
        Bộ đề luyện tập
      </h2>
      {shelves.length === 0 ? (
        <p className="border-border bg-card text-muted-foreground rounded-xl border-[1.5px] p-6 text-center text-sm">
          Chưa có đề nào để luyện. Quay lại sau nhé.
        </p>
      ) : (
        <>
          {tags.length > 0 && (
            <TagFilterBar tags={tags} activeTagId={activeTagId} onChange={setActiveTagId} />
          )}
          {visible.map((shelf) => (
            <ExamShelf key={shelf.tag?.id ?? 'latest'} shelf={shelf} activities={activities} onOpenMode={openMode} />
          ))}
        </>
      )}
      {modeDialog}
    </section>
  )
}
