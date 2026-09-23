/**
 * Menu dọc dùng CHUNG cho sidebar (desktop) và drawer (mobile) — cùng danh sách item,
 * chỉ khác `onNavigate` (drawer truyền vào để tự đóng khi chọn mục, xem
 * `app-shell-layout.tsx`).
 */
import type { ComponentType } from 'react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

export type AppShellNavItem = {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
}

type Props = {
  items: readonly AppShellNavItem[]
  /** Có mặt trong drawer mobile — đóng drawer khi chọn một mục. */
  onNavigate?: () => void
}

export function AppShellNav({ items, onNavigate }: Props) {
  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex w-full items-center gap-2 border-l-[3px] px-4 py-5 text-base font-bold transition-colors',
              isActive
                ? 'border-primary bg-primary-soft text-primary-soft-foreground'
                : 'border-transparent text-muted-foreground hover:bg-accent',
            )
          }
        >
          <item.icon className="size-5 shrink-0" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
