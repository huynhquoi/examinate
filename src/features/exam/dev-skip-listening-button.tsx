/**
 * Nút BỎ QUA PHẦN NGHE — chỉ tồn tại khi phát triển.
 *
 * ─── VÌ SAO CÓ ─────────────────────────────────────────────────────────────
 *
 * Băng thật dài 45 phút. Muốn kiểm phần Đọc / nộp bài / bảng điểm thì không ai ngồi
 * nghe hết, và bỏ qua bằng cách sửa DB tay thì mỗi lần test là một lần mở psql.
 *
 * ─── VÌ SAO NÓ KHÔNG PHẢI LỖ BẢO MẬT ──────────────────────────────────────
 *
 * `import.meta.env.DEV` là hằng số Vite thay lúc build: ở bản production nó thành
 * `false`, cả component này bị tree-shake khỏi bundle. `verify:student-bundle` kiểm
 * bằng marker chuỗi, không tin lời hứa đó.
 *
 * Và kể cả nút có hiện, server vẫn từ chối nếu không phải instance local — xem ba lớp
 * chốt ở `supabase/functions/dev-skip-listening/index.ts`. Nút này là lớp mỏng nhất
 * trong ba lớp, cố ý: nó chỉ để đỡ phải nhìn thấy, không phải để bảo vệ.
 */
import { useState } from 'react'

const ENABLED = import.meta.env.DEV && import.meta.env.VITE_DEV_SHORTCUTS === 'true'

type Props = {
  token: string
  /** Gọi lại để trang đọc lại trạng thái từ server sau khi mốc đã dời. */
  onSkipped: () => void
}

export function DevSkipListeningButton({ token, onSkipped }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!ENABLED) return null

  return (
    <div className="border-amber-500/40 bg-amber-500/10 space-y-1 rounded-lg border p-2 text-xs">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            // Đọc env trực tiếp: file này là dev-only, không đáng thêm một export
            // vào `supabase-client.ts` mà đường thi thật không dùng.
            const base = import.meta.env.VITE_SUPABASE_URL as string
            const res = await fetch(`${base}/functions/v1/dev-skip-listening`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token }),
            })
            const body = await res.json().catch(() => null)
            if (!res.ok) throw new Error(body?.message ?? `HTTP ${res.status}`)
            onSkipped()
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
          } finally {
            setBusy(false)
          }
        }}
        className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
      >
        {busy ? 'Đang bỏ qua…' : 'DEV: bỏ qua phần Nghe'}
      </button>
      <p className="text-amber-700 dark:text-amber-400">
        Chỉ có khi chạy dev. Dời mốc để hạn phần Nghe rơi vào ngay bây giờ.
      </p>
      {error !== null && <p className="text-destructive">{error}</p>}
    </div>
  )
}
