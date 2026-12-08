import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { WelcomeAction } from '../latest-practice'

type Props = {
  studentName: string
  action: WelcomeAction
  className?: string
}

export function HomeWelcomeCard({ studentName, action, className }: Props) {
  return (
    <div
      className={cn(
        'bg-primary text-primary-foreground relative flex flex-col gap-3 overflow-hidden rounded-xl p-5',
        className,
      )}
    >
      <div aria-hidden className="absolute -top-12 -right-12 size-40 rounded-full bg-white/10" />
      <div aria-hidden className="absolute -right-6 -bottom-16 size-32 rounded-full bg-white/10" />
      <h1 className="relative">
        <span className="block text-xs font-bold tracking-widest uppercase">Chào bạn</span>
        <span className="mt-1 block text-2xl leading-tight font-bold">{studentName}</span>
      </h1>
      <p className="relative text-sm leading-relaxed">{action.text}</p>
      <Link
        to={action.to}
        className="text-primary-soft-foreground relative mt-auto inline-flex items-center gap-1.5 self-start rounded-md bg-white px-4 py-2 text-sm font-semibold transition-colors hover:bg-white/90 pointer-coarse:min-h-11"
      >
        {action.cta}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  )
}
