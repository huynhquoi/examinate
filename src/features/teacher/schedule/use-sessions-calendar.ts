import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'
import type { CalendarSession } from './schedule-month'

const TICK_MS = 60_000

// Moves "today" and "in progress" along while the page stays open.
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function useSessionsCalendar(from: string, to: string) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'sessions-calendar', from, to],
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('class_sessions_calendar', { p_from: from, p_to: to })
      if (error) throw error
      return (data as { sessions: CalendarSession[] }).sessions
    },
  })
}
