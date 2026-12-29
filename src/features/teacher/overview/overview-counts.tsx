import { ArrowRight, BookOpen, ClipboardCheck, GraduationCap, School, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { AdminOverview } from './use-admin-overview'

type Props = {
  // For both: null when it could not be loaded, undefined while loading.
  overview: AdminOverview | null | undefined
  submitted: number | null | undefined
  submittedStale: boolean
  classId: string | null
  days: 7 | 30
}

type Tile = { to: string; label: string; icon: LucideIcon; value: number | null | undefined; notes: string[]; stale?: boolean }

const format = (value: number) => value.toLocaleString('vi-VN')

export function OverviewCounts({ overview, submitted, submittedStale, classId, days }: Props) {
  const counts = overview?.counts
  const missing = overview === null ? null : undefined
  // Missing until the database has the newest migration: no note then, never a made-up zero.
  const classesWithStudents = counts?.classesWithStudents
  const noClass = overview?.todo.studentsNoClass ?? 0
  const practiceSearch = new URLSearchParams({ ...(classId && { class: classId }), days: String(days) })
  const tiles: Tile[] = [
    {
      to: '/admin/users?role=student',
      label: 'Học viên',
      icon: GraduationCap,
      value: counts?.students ?? missing,
      notes: counts ? [`${format(counts.students - noClass)} đã xếp lớp`, `${format(noClass)} chưa xếp lớp`] : [],
    },
    {
      to: '/admin/classes',
      label: 'Lớp học',
      icon: School,
      value: counts?.classes ?? missing,
      notes: counts && classesWithStudents !== undefined
        ? [
            `${format(classesWithStudents)} có học viên`,
            `${format(counts.classes - classesWithStudents)} chưa có học viên`,
          ]
        : [],
    },
    {
      to: '/admin/exams',
      label: 'Đề thi',
      icon: BookOpen,
      value: counts?.exams ?? missing,
      notes: counts
        ? [`${format(counts.exams - counts.hiddenExams)} đang hiển thị`, `${format(counts.hiddenExams)} đang ẩn`]
        : [],
    },
    {
      to: `/admin/practice?${practiceSearch}`,
      label: 'Bài thi đã nộp',
      icon: ClipboardCheck,
      value: submitted,
      notes: [`Trong ${days} ngày qua`, classId ? 'Của lớp đang chọn' : 'Của mọi học viên'],
      stale: submittedStale,
    },
  ]

  return (
    <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {tiles.map(({ to, label, icon: Icon, value, notes, stale }) => (
        <li key={label} className="min-w-0">
          <Link
            to={to}
            className="group border-border bg-card hover:bg-accent focus-visible:ring-ring/50 block h-full rounded-xl border-[1.5px] p-4 transition-colors outline-none focus-visible:ring-2 sm:p-5"
          >
            <span className="flex items-center gap-2">
              <span className="bg-primary-soft text-primary-soft-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 grow text-sm font-medium">{label}</span>
              <ArrowRight
                aria-hidden
                className="text-muted-foreground size-4 shrink-0 max-sm:hidden transition-transform group-hover:translate-x-0.5"
              />
            </span>
            <span className={cn('mt-3 block text-3xl font-bold tabular-nums transition-opacity', stale && 'opacity-60')}>
              {value === undefined ? '…' : value === null ? '—' : format(value)}
            </span>
            {notes.map((note) => (
              <span key={note} className="text-muted-foreground block text-xs leading-5">
                {note}
              </span>
            ))}
          </Link>
        </li>
      ))}
    </ul>
  )
}
