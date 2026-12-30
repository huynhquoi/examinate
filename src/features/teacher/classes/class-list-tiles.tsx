import { Activity, ClipboardCheck, GraduationCap, Users } from 'lucide-react'
import { StatTiles } from '../student-detail/stat-tiles'
import type { ClassRow, ClassStats } from '../use-classes'

type Props = { classes: ClassRow[]; stats: Map<string, ClassStats> | undefined; statsLoading: boolean }

export function ClassListTiles({ classes, stats, statsLoading }: Props) {
  const teaching = classes.filter((c) => c.endedAt === null)
  const ended = classes.length - teaching.length
  const sum = (pick: (s: ClassStats) => number) => {
    if (!stats) return statsLoading ? '…' : '—'
    return teaching.reduce((total, c) => total + (stats.has(c.id) ? pick(stats.get(c.id)!) : 0), 0).toLocaleString('vi-VN')
  }

  return (
    <StatTiles
      tiles={[
        {
          label: 'Lớp đang dạy',
          icon: GraduationCap,
          value: teaching.length.toLocaleString('vi-VN'),
          note: ended > 0 ? `${ended} lớp đã kết thúc` : 'Chưa có lớp nào kết thúc',
        },
        {
          label: 'Học viên',
          icon: Users,
          value: sum((s) => s.student_count),
          note: 'Trong các lớp đang dạy',
        },
        { label: 'Có học', icon: Activity, value: sum((s) => s.active_students), note: 'Học viên có học trong 7 ngày qua' },
        { label: 'Bài nộp', icon: ClipboardCheck, value: sum((s) => s.submissions), note: 'Bài Thi thử nộp trong 7 ngày qua' },
      ]}
    />
  )
}
