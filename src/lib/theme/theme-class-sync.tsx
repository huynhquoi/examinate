import { useEffect } from 'react'
import { useThemeMode } from './theme-preference-store'

export function ThemeClassSync(): null {
  const mode = useThemeMode()

  useEffect(() => {
    const root = document.documentElement
    const dark = mode === 'dark'
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  }, [mode])

  return null
}
