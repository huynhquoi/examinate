import { ChevronsUpDown, LogOut, UserRound } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'
import { signOut, useTeacherSession } from '@/features/teacher/use-teacher-session'

export function TeacherAccountBlock() {
  const session = useTeacherSession()
  const email = session.status === 'signed-in' ? session.email : null

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'sm' }),
            'min-w-0 flex-1 justify-between font-normal text-muted-foreground',
          )}
          aria-label="Menu tài khoản"
        >
          <UserRound aria-hidden className="sm:hidden" />
          <span className="hidden truncate sm:inline" title={email ?? undefined}>
            {email ?? 'Tài khoản'}
          </span>
          <ChevronsUpDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-56">
          {email !== null && (
            <>
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                {email}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
            <LogOut />
            Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ThemeToggle />
    </div>
  )
}
