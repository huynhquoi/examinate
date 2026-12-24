import { useState } from 'react'

const STORAGE_KEY = 'examinate:sidebar-collapsed'
const AUTO_COLLAPSE_BELOW_PX = 1280

function readCollapsed(): boolean {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved !== null) return saved === '1'
  } catch {
    // Storage blocked (private mode, disabled cookies): fall through to the width default.
  }
  // No saved preference: start as an icon rail on narrow desktops so content keeps its room.
  return window.innerWidth < AUTO_COLLAPSE_BELOW_PX
}

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(readCollapsed)

  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // Storage blocked: the preference just won't survive a reload.
    }
  }

  return { collapsed, toggle }
}
