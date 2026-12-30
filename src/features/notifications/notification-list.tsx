import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AppNotification } from './notification-link'
import { notificationPath } from './notification-link'
import { formatNotificationTime, notificationDetail, notificationTitle } from './notification-text'
import type { useNotifications } from './use-notifications'

type Props = {
  role: 'admin' | 'teacher' | 'student'
  state: ReturnType<typeof useNotifications>
  onNavigate: () => void
}

export function NotificationList({ role, state, onNavigate }: Props) {
  const { unread, items, hasMore, listStatus, retry, loadMore, markRead } = state
  const now = Date.now()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // The clicked button disappears, so keyboard focus moves to the last row; Tab then reaches the new rows.
  function focusLastRow() {
    const lastRow = listRef.current?.querySelector<HTMLElement>('li:last-child a')
    ;(lastRow ?? headingRef.current)?.focus({ preventScroll: true })
  }

  function openItem(n: AppNotification) {
    // Not awaited: a failed "read" must never hold up the navigation.
    if (n.read_at === null) void markRead([n.id])
    onNavigate()
  }

  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-2 border-b px-4 py-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-sm font-bold outline-none">Thông báo</h2>
        {unread > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              headingRef.current?.focus()
              void markRead(null)
            }}
          >
            Đánh dấu đã đọc tất cả
          </Button>
        )}
      </div>
      <div className="max-h-[min(28rem,70dvh)] overflow-y-auto">
        {items?.length === 0 && (
          <p className="text-muted-foreground px-4 py-8 text-center text-sm">Chưa có thông báo nào.</p>
        )}
        {items !== null && items.length > 0 && (
          <ul ref={listRef} className="divide-y">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  to={notificationPath(n, role)}
                  onClick={() => openItem(n)}
                  className={cn(
                    'hover:bg-accent focus-visible:bg-accent flex gap-3 px-4 py-3 text-sm outline-none',
                    n.read_at === null && 'bg-primary/5',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read_at === null && 'bg-primary')}
                  />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className={cn('block', n.read_at === null && 'font-semibold')}>
                      {n.read_at === null && <span className="sr-only">Chưa đọc: </span>}
                      {notificationTitle(n, now)}
                    </span>
                    <span className="block break-words">{n.target_name}</span>
                    <span className="text-muted-foreground block break-words text-xs">{notificationDetail(n)}</span>
                    <span className="text-muted-foreground block text-xs">
                      Báo lúc {formatNotificationTime(n.created_at)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {listStatus === 'loading' && (
          <p role="status" className="text-muted-foreground px-4 py-3 text-center text-sm">
            Đang tải…
          </p>
        )}
        {listStatus === 'error' && (
          <div role="alert" className="flex flex-col items-center gap-2 px-4 py-4 text-center text-sm">
            <p>Chưa tải được thông báo.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                focusLastRow()
                retry()
              }}
            >
              Thử lại
            </Button>
          </div>
        )}
        {hasMore && listStatus === 'idle' && (
          <div className="flex justify-center p-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                focusLastRow()
                loadMore()
              }}
            >
              Xem thêm
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
