/**
 * Khối tài khoản HS trong sidebar/drawer — avatar + tên + `ThemeToggle`. Chuyển ra
 * khỏi `practice-shell.tsx` (phase 03, Related Code Files) cùng `avatarInitial`/
 * `avatarColor`/`hashString`/`useShellStudentName` — `app-shell/` phải presentational
 * thuần, không tự gọi API.
 *
 * KHÔNG lưu tên vào localStorage (tên là credential, `practice-identity-store.ts`)
 * — chỉ giữ trong state React, mất khi F5, tự tải lại từ server. Lỗi ở đây (token
 * chết, mất mạng) bỏ qua lặng lẽ: đây chỉ là hiển thị trang trí, `/practice`/
 * `/dictation` tự lo định danh lại qua đường riêng nếu token thật sự chết.
 */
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

/**
 * Chữ cái đầu của TỪ CUỐI trong tên (tên gọi hằng ngày, "Nguyễn Văn An" → "A") —
 * phân biệt tốt hơn lấy họ, vì một lớp thường trùng khá nhiều họ "Nguyễn".
 */
function avatarInitial(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  return last.charAt(0).toUpperCase() || '?'
}

/** Màu suy từ tên, kiểu avatar chữ cái của Google — cùng tên luôn ra cùng màu. */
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
        // Trang trí thuần tuý — im lặng bỏ qua, không tự ý xử lý token chết ở đây.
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
          <span className="truncate text-sm font-medium">{studentName}</span>
        </div>
      ) : (
        <span />
      )}
      <ThemeToggle />
    </div>
  )
}
