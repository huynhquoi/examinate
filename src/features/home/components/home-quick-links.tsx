import { ArrowRight, GraduationCap, Headphones, History, ListChecks, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

type QuickLink = { to: string; title: string; desc: string; icon: LucideIcon; tone: string }

const LINKS: QuickLink[] = [
  {
    to: '/practice',
    title: 'Luyện đề',
    desc: 'Full test hoặc từng Part',
    icon: GraduationCap,
    tone: 'bg-primary-soft text-primary-soft-foreground',
  },
  {
    to: '/dictation',
    title: 'Nghe điền từ',
    desc: 'Nghe và điền từ còn thiếu',
    icon: Headphones,
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  },
  {
    to: '/history',
    title: 'Lịch sử luyện tập',
    desc: 'Xem lại bài đã làm',
    icon: History,
    tone: 'bg-success-soft text-success-soft-foreground',
  },
  {
    to: '/dictation/history',
    title: 'Lịch sử nghe',
    desc: 'Các đoạn đã nghe điền từ',
    icon: ListChecks,
    tone: 'bg-accent-pink-soft text-accent-pink-soft-foreground',
  },
]

export function HomeQuickLinks() {
  return (
    <section aria-labelledby="home-quick-links" className="w-full space-y-3">
      <h2 id="home-quick-links" className="text-lg font-bold">
        Truy cập nhanh
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {LINKS.map(({ to, title, desc, icon: Icon, tone }) => (
          <Link
            key={to}
            to={to}
            className="border-border bg-card hover:border-primary-soft-border hover:bg-accent group flex items-center gap-3 rounded-xl border-[1.5px] p-4 transition-colors"
          >
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${tone}`}>
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{title}</span>
              <span className="text-muted-foreground block text-sm leading-snug">{desc}</span>
            </span>
            <ArrowRight
              className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        ))}
      </div>
    </section>
  )
}
