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

type Mode = 'all' | 'segment'

export function DevSkipListeningButton({ token, onSkipped }: Props) {
  const [busy, setBusy] = useState<Mode | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!ENABLED) return null

  const skip = async (mode: Mode) => {
    setBusy(mode)
    setError(null)
    try {
      // Đọc env trực tiếp: file này là dev-only, không đáng thêm một export vào
      // `supabase-client.ts` mà đường thi thật không dùng.
      const base = import.meta.env.VITE_SUPABASE_URL as string
      const res = await fetch(`${base}/functions/v1/dev-skip-listening`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, mode }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.message ?? `HTTP ${res.status}`)

      if (mode === 'all') {
        onSkipped()
      } else {
        /**
         * Bỏ qua MỘT đoạn thì phải tải lại trang.
         *
         * `offsetAt()` trong `use-sequential-audio` tính từ mốc server CHỤP LÚC MỞ TRANG,
         * nên dời mốc trong DB xong client vẫn dùng số cũ. Không thể "tắt audio rồi phát
         * cái sau" ở client: watchdog trong hook đó so `currentTime` với vị trí server
         * tính rồi KÉO VỀ — chính cơ chế chặn học sinh tua.
         *
         * `onSkipped` không dùng được ở đây: nó là `onSectionEnd`, tức chuyển sang phần
         * Đọc. Tải lại trang là đường resume thật (§6), nên lối tắt này còn kiểm luôn
         * đường đó.
         */
        window.location.reload()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="border-amber-500/40 bg-amber-500/10 space-y-1 rounded-lg border p-2 text-sm">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void skip('segment')}
          className="rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          {busy === 'segment' ? 'Đang bỏ qua…' : 'DEV: bỏ qua đoạn này'}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void skip('all')}
          className="rounded-md bg-amber-700 px-2 py-1 font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
        >
          {busy === 'all' ? 'Đang bỏ qua…' : 'DEV: bỏ qua phần Nghe'}
        </button>
      </div>
      <p className="text-amber-700 dark:text-amber-400">
        Chỉ có khi chạy dev. Dời mốc phía server nên câu hiển thị cũng nhảy theo — bỏ qua
        một đoạn sẽ tải lại trang.
      </p>
      {error !== null && <p className="text-destructive">{error}</p>}
    </div>
  )
}
