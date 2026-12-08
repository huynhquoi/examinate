import { useEffect, useState } from 'react'

const STORAGE_KEY = 'examinate:sidebar-collapsed'

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    // Storage blocked (private mode, disabled cookies): default to expanded.
    return false
  }
}

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(readCollapsed)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0')
    } catch {
      // Storage blocked: the preference just won't survive a reload.
    }
  }, [collapsed])

  return { collapsed, toggle: () => setCollapsed((c) => !c) }
}
