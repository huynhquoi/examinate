/**
 * Form nhập họ tên cho `/practice` — MỘT input, không state ngoài tên đang gõ.
 *
 * CẤM tên ví dụ, kể cả trong placeholder. Sự cố này đã xảy ra THẬT ở `/j/:slug`
 * (phase 05: form viết "Ví dụ: Nguyễn Văn An", roster thật có em "Nguyễn Văn A" —
 * chuỗi con). Nhập lại đúng tên là vào lại được, nên một cái tên Việt trông như
 * thật ở đây là gợi ý credential. Nói LUẬT, không cho ví dụ.
 */
import { useState } from 'react'
import { cn } from '@/lib/utils'

type Props = {
  onSubmit: (name: string) => void
  submitting: boolean
  /** Lỗi server đã cân nhắc (vd. tên không khớp roster) — hiện nguyên văn, giữ form. */
  rejected: string | null
  /** Sự cố hệ thống/mạng — câu đúng là "thử lại", không phải "gõ lại tên". */
  failed: string | null
  /**
   * Thử lại KHÔNG đi qua `onSubmit` — ở nhánh `failed`, `identityToken` vẫn còn hợp
   * lệ (chỉ 403 mới xoá nó), nên "thử lại" nghĩa là gọi lại `loadHub`, không phải
   * submit ô tên đang RỖNG (form mới mount lại, chưa ai gõ gì). Trước khi có prop
   * này, nút "Thử lại" là một cú click chết — `submit()` no-op khi tên rỗng.
   */
  onRetry: () => void
}

export function IdentifyForm({ onSubmit, submitting, rejected, failed, onRetry }: Props) {
  const [name, setName] = useState('')

  const submit = () => {
    const trimmed = name.trim()
    if (trimmed.length === 0) return
    onSubmit(trimmed)
  }

  return (
    <div className="border-border bg-card space-y-5 rounded-xl border p-6">
      <div className="space-y-1">
        <p className="text-muted-foreground text-xs tracking-wide uppercase">Luyện tập</p>
        <h1 className="text-xl font-semibold">Nhập họ và tên của bạn</h1>
      </div>

      <p className="bg-muted text-muted-foreground rounded-lg p-3 text-sm">
        Gõ <strong className="text-foreground">đúng họ và tên như giáo viên đã nhập</strong> —
        đầy đủ, <strong className="text-foreground">có dấu</strong>, không viết tắt.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="space-y-3"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
          // Ba thứ này cùng phục vụ một mục đích: không để trình duyệt hay thiết bị
          // gợi ý tên nào. Tên là credential.
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={120}
          placeholder="Họ và tên"
          aria-label="Họ và tên"
          className={cn(
            'border-border bg-background w-full rounded-lg border px-3 py-2.5 text-sm',
            'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            'disabled:opacity-50',
          )}
        />

        {rejected !== null && (
          <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{rejected}</p>
        )}

        {failed !== null && (
          <div className="bg-destructive/10 text-destructive space-y-2 rounded-lg p-3 text-sm">
            <p>{failed}</p>
            <button
              type="button"
              onClick={onRetry}
              disabled={submitting}
              className="font-semibold underline disabled:opacity-50"
            >
              Thử lại
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || name.trim().length === 0}
          className={cn(
            'w-full rounded-lg px-4 py-3 text-sm font-semibold',
            'bg-primary text-primary-foreground hover:bg-primary/90',
            'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
            'disabled:opacity-50',
          )}
        >
          {submitting ? 'Đang vào…' : 'Vào luyện tập'}
        </button>
      </form>
    </div>
  )
}
