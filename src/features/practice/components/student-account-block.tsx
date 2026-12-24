import { useEffect, useState } from 'react'
import { ThemeToggle } from '@/components/theme-toggle'
import { practiceHub } from '@/features/practice/practice-api'
import { readIdentityToken } from '@/features/practice/practice-identity-store'

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash)
}

function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  return last.charAt(0).toUpperCase() || '?'
}

function avatarColor(name: string): string {
  const hue = hashString(name) % 360
  return `hsl(${hue} 55% 45%)`
}

function useShellStudentName(): string | null {
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) return
    let cancelled = false
    practiceHub(token)
      .then((hub) => {
        if (!cancelled) setName(hub.studentName)
      })
      .catch(() => {
      })
    return () => {
      cancelled = true
    }
  }, [])

  return name
}

export function StudentAccountBlock() {
  const studentName = useShellStudentName()

  return (
    <div className="flex items-center justify-between gap-2">
      {studentName !== null ? (
        <div className="flex min-w-0 items-center gap-2" title={studentName}>
          <div
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
            style={{ backgroundColor: avatarColor(studentName) }}
            aria-hidden="true"
          >
            {avatarInitial(studentName)}
          </div>
          <span className="hidden max-w-48 truncate text-sm font-medium sm:inline">{studentName}</span>
        </div>
      ) : (
        <span />
      )}
      <ThemeToggle />
    </div>
  )
}
