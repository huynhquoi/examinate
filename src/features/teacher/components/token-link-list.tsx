/**
 * Danh sách link để GV dán vào Zalo/email.
 *
 * Định dạng `Tên: link` mỗi dòng — dán được trực tiếp, và GV nhìn thấy tên nên
 * không gửi lẫn link của em này cho em khác.
 *
 * Chỉ hiện link của lượt CÒN DÙNG ĐƯỢC: gửi cho học sinh một link đã nộp hoặc đã
 * hết hạn là làm em ấy tưởng mình được thi.
 */
import { useState } from 'react'
import type { AttemptRow } from '../use-attempts'

/**
 * `window.location.origin`, không phải hằng số cấu hình.
 *
 * Link phải trỏ về đúng nơi GV đang mở trang: localhost khi thử, domain thật khi
 * dùng thật. Một biến môi trường ở đây là một thứ nữa để cấu hình sai.
 */
const linkFor = (token: string) => `${window.location.origin}/t/${token}`

const isUsable = (a: AttemptRow, now: number) =>
  a.status !== 'submitted' && a.status !== 'expired' && new Date(a.expires_at).getTime() > now

export function TokenLinkList({ attempts }: { attempts: AttemptRow[] }) {
  const [copied, setCopied] = useState(false)
  const now = Date.now()
  const usable = attempts.filter((a) => isUsable(a, now))

  if (usable.length === 0) return null

  const text = usable
    .map((a) => `${a.student?.full_name ?? 'HS'}: ${linkFor(a.token)}`)
    .join('\n')

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API cần quyền / HTTPS. Textarea bên dưới vẫn chọn tay được, nên
      // thất bại ở đây không chặn GV làm việc.
      setCopied(false)
    }
  }

  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Link cho học sinh ({usable.length})</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Mỗi em một link riêng. Chỉ hiện lượt còn dùng được.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copyAll()}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm font-medium"
        >
          {copied ? 'Đã copy!' : 'Copy tất cả'}
        </button>
      </div>

      {/* `readOnly` + chọn được: đường thoát khi Clipboard API bị chặn. */}
      <textarea
        readOnly
        value={text}
        rows={Math.min(10, usable.length + 1)}
        onFocus={(e) => e.currentTarget.select()}
        className="border-border w-full rounded-lg border bg-transparent p-3 font-mono text-xs"
      />
    </section>
  )
}
