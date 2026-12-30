import { useState } from 'react'
import { Bell } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { NotificationList } from './notification-list'
import { useNotifications } from './use-notifications'

export function NotificationBell({ role }: { role: 'admin' | 'teacher' | 'student' }) {
  const [open, setOpen] = useState(false)
  const state = useNotifications(open)
  const { unread } = state

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative shrink-0 pointer-coarse:size-11')}
        aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="bg-destructive absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label="Thông báo"
        className="w-[min(24rem,calc(100vw-2rem))] p-0"
      >
        <NotificationList role={role} state={state} onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  )
}
