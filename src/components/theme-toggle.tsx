/**
 * Nút bật/tắt dark mode. CHƯA MOUNT ở phase 02 — phase 03 đặt vào khối tài khoản
 * sidebar (GV + HS, `plan.md` §Phases). Đứng riêng ở đây để phase 03 chỉ cần import.
 *
 * Dùng `buttonVariants` trực tiếp trên thẻ `<button>` thay vì `<Button asChild>` bọc
 * quanh nó: `components/ui/button.tsx` (đóng bao `/t/:token`, phase 01) không có
 * `forwardRef`, nên bọc trong `Slot`/trigger Radix nào đó sẽ gãy ref forwarding.
 */
import { Moon, Sun } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { setThemePreference, useThemeMode } from '@/lib/theme/theme-preference-store'

export function ThemeToggle() {
  const mode = useThemeMode()
  const isDark = mode === 'dark'

  return (
    <button
      type="button"
      aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      aria-pressed={isDark}
      onClick={() => setThemePreference(isDark ? 'light' : 'dark')}
      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}
