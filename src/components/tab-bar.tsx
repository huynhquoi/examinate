/**
 * Thanh tab tự viết — KHÔNG dùng `@radix-ui/react-tabs`.
 *
 * `button.tsx` của repo này đã bị đóng băng, KHÔNG có `forwardRef`, nên `asChild` của
 * Radix vỡ. Một "hàng nút + state" không cần thêm dependency Radix cho việc đó (KISS/
 * YAGNI). Công thức class active state copy từ `teacher-shell.tsx` (`primary-soft`).
 *
 * Đặt ở `src/components/` (trung lập, tiền lệ `error-boundary.tsx`) vì có từ 2 nơi dùng
 * (Phase 03 — `results.tsx`; Phase 04 — UI học sinh).
 */
import { cn } from '@/lib/utils'

export function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: string[]
  active: number
  onChange: (index: number) => void
}) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border">
      {tabs.map((label, i) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={i === active}
          onClick={() => onChange(i)}
          className={cn(
            'flex items-center gap-1.5 rounded-t-lg border border-b-0 border-transparent px-3 py-1.5 text-sm font-medium transition-colors',
            i === active
              ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
              : 'text-muted-foreground hover:bg-accent',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
