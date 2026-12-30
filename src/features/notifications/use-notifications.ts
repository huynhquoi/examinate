import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase-client'
import type { AppNotification } from './notification-link'

const REFRESH_MS = 2 * 60 * 1000
const PAGE_SIZE = 20

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    const { data, error } = await supabase.rpc(name, args)
    return error ? null : (data as T)
  } catch {
    return null
  }
}

// The caller remounts this per account (key), so nothing carries over to the next one.
export function useNotifications(open: boolean) {
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState<AppNotification[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [listStatus, setListStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  // An answer older than the latest refresh or "read" click must not overwrite it.
  const countVersion = useRef(0)
  const listVersion = useRef(0)
  const lastBefore = useRef<string | null>(null)
  const listLoading = useRef(false)

  const refreshCount = useCallback(async () => {
    const version = ++countVersion.current
    const count = await rpc<number>('notification_unread_count')
    if (count !== null && version === countVersion.current) setUnread(count)
  }, [])

  const loadList = useCallback(async (before: string | null) => {
    const version = ++listVersion.current
    lastBefore.current = before
    listLoading.current = true
    setListStatus('loading')
    const page = await rpc<AppNotification[]>('notification_list', { p_limit: PAGE_SIZE, p_before: before })
    if (version !== listVersion.current) return
    listLoading.current = false
    setListStatus(page === null ? 'error' : 'idle')
    if (page === null) return
    setItems((current) => (before === null ? page : [...(current ?? []), ...page]))
    setHasMore(page.length === PAGE_SIZE)
  }, [])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshCount()
    }
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refreshCount])

  useEffect(() => {
    if (!open) return
    void refreshCount()
    void loadList(null)
  }, [open, refreshCount, loadList])

  const markRead = useCallback(
    async (ids: string[] | null) => {
      const readAt = new Date().toISOString()
      countVersion.current += 1
      listVersion.current += 1
      const interrupted = listLoading.current
      listLoading.current = false
      setListStatus('idle')
      setUnread((n) => (ids === null ? 0 : Math.max(0, n - ids.length)))
      setItems(
        (current) =>
          current?.map((n) => (n.read_at === null && (ids === null || ids.includes(n.id)) ? { ...n, read_at: readAt } : n)) ??
          null,
      )
      await rpc('notification_mark_read', { p_ids: ids })
      void refreshCount()
      // The click discarded a page still loading, so load that same page again.
      if (interrupted) void loadList(lastBefore.current)
    },
    [refreshCount, loadList],
  )

  return {
    unread,
    items,
    hasMore,
    listStatus,
    // Repeats the page that failed, so the pages already shown stay.
    retry: () => void loadList(lastBefore.current),
    loadMore: () => void loadList(items?.at(-1)?.created_at ?? null),
    markRead,
  }
}
