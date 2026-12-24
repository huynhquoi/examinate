import { Card } from '@/components/ui/card'
import { buildFeed, filterFeed, groupByDay, type FeedMode } from '../history-feed'
import type { PracticeAttemptRow, StudySessionRow } from '../practice-history-types'
import { HistoryFeedItem } from './history-feed-item'

type Props = { attempts: PracticeAttemptRow[]; studySessions: StudySessionRow[]; mode: FeedMode; fromExamId?: string }

export function StudentActivityList({ attempts, studySessions, mode, fromExamId }: Props) {
  const groups = groupByDay(filterFeed(buildFeed(attempts, studySessions), mode))

  if (groups.length === 0) {
    return (
      <Card className="py-4">
        <p className="text-muted-foreground px-4 text-center text-sm">Chưa có lịch sử nào.</p>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.label + group.items[0].key} className="space-y-1">
          <h2 className="text-muted-foreground text-sm font-semibold">{group.label}</h2>
          <ul className="space-y-1">
            {group.items.map((item) => (
              <HistoryFeedItem key={item.key} item={item} fromExamId={fromExamId} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
