import { ChevronDown, GraduationCap, Plus, UserCog } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function CreatePersonMenu({ onCreate }: { onCreate: (role: 'student' | 'teacher') => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={buttonVariants()}>
        <Plus />
        Tạo người dùng
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onCreate('student')}>
          <GraduationCap />
          Học viên
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onCreate('teacher')}>
          <UserCog />
          Giáo viên
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
