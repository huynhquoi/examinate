/**
 * Khối tài khoản GV trong sidebar/drawer — email (bấm mở menu tài khoản) + `ThemeToggle`.
 * Tách khỏi `teacher-shell.tsx` (phase 03) vì `app-shell/` phải presentational thuần và
 * KHÔNG được biết tới `useTeacherSession` (Supabase Auth) — bundle học sinh không
 * được kéo theo nó (`verify:student-bundle`).
 *
 * Đăng xuất nằm TRONG menu, không phải nút rời: sidebar 220px không đủ chỗ cho email +
 * nút có chữ (email bị cắt còn vài ký tự). Menu cũng là chỗ để thêm mục tài khoản sau
 * này (đổi mật khẩu…).
 */
import { ChevronsUpDown, LogOut } from 'lucide-react'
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
        {/* `buttonVariants` thẳng lên trigger — `Button` không forwardRef, `asChild` gãy. */}
        <DropdownMenuTrigger
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'sm' }),
            'min-w-0 flex-1 justify-between font-normal text-muted-foreground',
          )}
          aria-label="Menu tài khoản"
        >
          <span className="truncate" title={email ?? undefined}>
            {email ?? 'Tài khoản'}
          </span>
          <ChevronsUpDown />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-56">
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
