import { useEffect, useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { ThemeToggle } from '@/components/theme-toggle'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signOut } from '@/features/auth/use-session'
import { practiceHub } from '@/features/practice/practice-api'
import { cn } from '@/lib/utils'

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash)
}

function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  return last.charAt(0).toUpperCase() || '?'
}

function avatarColor(name: string): string {
  const hue = hashString(name) % 360
  return `hsl(${hue} 55% 45%)`
}

function useShellStudentName(): string | null {
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    practiceHub()
      .then((hub) => {
        if (!cancelled) setName(hub.studentName)
      })
      .catch(() => {
      })
    return () => {
      cancelled = true
    }
  }, [])

  return name
}

// Signing out drops the answers of an open attempt just like leaving the page does.
const isDoingAttempt = (pathname: string) =>
  /^\/practice\/[^/]+\/do$/.test(pathname) || /^\/dictation\/(?!history\/)[^/]+\/[^/]+$/.test(pathname)

export function StudentAccountBlock() {
  const studentName = useShellStudentName()
  const { pathname } = useLocation()
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex items-center justify-between gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'min-w-0 gap-2 px-1.5')}
          aria-label="Menu tài khoản"
          title={studentName ?? undefined}
        >
          {studentName !== null ? (
            <>
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                style={{ backgroundColor: avatarColor(studentName) }}
                aria-hidden="true"
              >
                {avatarInitial(studentName)}
              </span>
              <span className="hidden max-w-48 truncate text-sm font-medium sm:inline">{studentName}</span>
            </>
          ) : (
            <UserRound aria-hidden />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-48">
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => (isDoingAttempt(pathname) ? setConfirming(true) : void signOut())}
          >
            <LogOut />
            Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ThemeToggle />
      <LeaveAttemptConfirmDialog
        open={confirming}
        onStay={() => setConfirming(false)}
        onLeave={() => void signOut()}
      />
    </div>
  )
}
