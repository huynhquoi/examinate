import { Flame, Star } from 'lucide-react'
import heroUrl from '@/assets/home-hero.svg'
import type { HomeProgress } from '../student-home-api'

type Props = { studentName: string; streak: HomeProgress['streak'] | null }

const CHIP = 'bg-card text-foreground inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm whitespace-nowrap sm:px-4 font-semibold shadow-sm'

export function HomeGreetingBanner({ studentName, streak }: Props) {
  return (
    <section className="from-primary-soft to-card relative flex flex-col items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br via-amber-50 p-5 lg:flex-row lg:justify-between lg:gap-4 sm:p-8 dark:via-card">
      <div className="relative w-full min-w-0 flex-1 space-y-2">
        <h1 className="space-y-1">
          <span className="text-primary-soft-foreground block text-base font-semibold break-words sm:text-lg">
            Chào lại, {studentName} <span aria-hidden>👋</span>
          </span>
          <span className="block text-2xl leading-tight font-extrabold sm:text-3xl lg:text-4xl">Cùng luyện TOEIC mỗi ngày!</span>
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base">Duy trì thói quen luyện tập để tăng band score nhé.</p>
        {streak !== null && (
          <div className="flex flex-wrap gap-2 pt-2 sm:gap-3">
            <span className={CHIP}>
              <Flame className="size-5 text-orange-500" aria-hidden />
              Chuỗi {streak.current} ngày
            </span>
            <span className={CHIP}>
              <Star className="size-5 fill-amber-400 text-amber-500" aria-hidden />
              Dài nhất {streak.longest} ngày
            </span>
          </div>
        )}
      </div>
      <div className="relative h-36 w-full max-w-72 shrink-0 lg:h-44 lg:w-72">
        <img src={heroUrl} alt="" className="h-full w-full object-contain" />
      </div>
    </section>
  )
}
