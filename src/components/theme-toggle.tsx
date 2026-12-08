import { Moon, Sun } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DARK_MODE_ENABLED, setThemePreference, useThemeMode } from '@/lib/theme/theme-preference-store'

export function ThemeToggle() {
  const mode = useThemeMode()
  const isDark = mode === 'dark'

  if (!DARK_MODE_ENABLED) return null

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
