import { BookOpen, Headphones, Layers, PenLine, type LucideIcon } from 'lucide-react'
import type { GoalKey } from './home-goals'

export const GOAL_ICONS: Record<GoalKey, LucideIcon> = {
  reading: BookOpen,
  listening: Headphones,
  vocab: Layers,
  dictation: PenLine,
}

export const GOAL_TITLES: Record<GoalKey, string> = {
  reading: 'Luyện Đọc – 30 câu',
  listening: 'Luyện Nghe – 30 câu',
  vocab: 'Ôn Từ vựng – 20 từ',
  dictation: 'Luyện Nghe điền từ – 3 đoạn',
}

export const CARD = 'border-border bg-card rounded-2xl border-[1.5px] p-5 shadow-sm'
export const ICON_TILE = 'bg-primary-soft text-primary flex size-9 shrink-0 items-center justify-center rounded-lg'
