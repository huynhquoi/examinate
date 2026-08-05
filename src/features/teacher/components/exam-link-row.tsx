/**
 * Một HÀNG BẢNG link: trạng thái · tên · lớp · lượt · hạn · URL + copy · thao tác.
 *
 * Là `<tr>` chứ không phải thẻ riêng: một đề có thể có nhiều link, và mỗi link ba dòng
 * thì năm link đã thành một bức tường không quét mắt qua được. Bảng cho so sánh theo
 * cột — đúng việc GV làm ở đây ("link nào còn sống, link nào còn lượt").
 *
 * ─── URL LUÔN HIỆN, KỂ CẢ LINK ĐÃ CHẾT ─────────────────────────────────────
 *
 * Bản đầu ẩn ô địa chỉ của link đã chặn/hết hạn, lý do là "gửi link chết cho học sinh
 * là làm em ấy tưởng mình được thi". Nhưng nó lấy đi thứ quan trọng hơn: cái URL GV ĐÃ
 * PHÁT cho cả lớp. Muốn dùng lại buổi sau thì phải tạo link mới, và link cũ trong Zalo
 * của 30 em thành rác. Giờ URL luôn ở đó; nhãn trạng thái là thứ nói link sống hay chết.
 *
 * ─── CHẶN ĐẢO ĐƯỢC, "MỞ LẠI" GỘP CẢ GIA HẠN ────────────────────────────────
 *
 * Xem `useReopenLink` — gỡ chặn mà không gia hạn thì link hết hạn vẫn chết, và GV sẽ
 * tưởng nút hỏng. Link `full` thì `canReopen` tắt nút: hết lượt là hết lượt.
 */
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { canReopen, LINK_STATE_LABEL, linkState, type LinkRow } from '../exam-link-status'
import { EXPIRY_PRESETS } from '../use-exam-links'

const linkFor = (slug: string) => `${window.location.origin}/j/${slug}`

const STATE_CLASS: Record<string, string> = {
  usable: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  revoked: 'bg-destructive/10 text-destructive',
  expired: 'bg-muted text-muted-foreground',
  full: 'bg-amber-500/10 text-amber-700 dark:text-amber-500',
}

/**
 * NGÀY trước, GIỜ sau — `toLocaleString('vi-VN', {...})` cho ra "21:07 05-08", tức giờ
 * trước ngày. Trong một cột hạn thì đọc ngược như vậy làm GV nhìn nhầm; tách hai lời gọi
 * là cách duy nhất giữ đúng thứ tự mà vẫn dùng locale.
 */
const fmt = (iso: string) => {
  const d = new Date(iso)
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  const time = d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  return `${date} ${time}`
}

type Props = {
  link: LinkRow
  now: number
  busy: boolean
  onBlock: (linkId: string) => void
  onReopen: (linkId: string, hours: number) => void
  onDelete: (linkId: string) => void
}

export function ExamLinkRow({ link: l, now, busy, onBlock, onReopen, onDelete }: Props) {
  const [copied, setCopied] = useState(false)
  const [hours, setHours] = useState<number>(EXPIRY_PRESETS[0].hours)

  const state = linkState(l, now)
  const dead = state !== 'usable'
  const url = linkFor(l.slug)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API cần quyền / HTTPS. Ô địa chỉ readOnly bên cạnh vẫn chọn tay được,
      // nên thất bại ở đây không chặn GV làm việc.
      setCopied(false)
    }
  }

  return (
    <tr className="border-border border-t align-middle">
      <td className="p-2">
        <span
          className={cn(
            'rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap',
            STATE_CLASS[state],
          )}
        >
          {LINK_STATE_LABEL[state]}
        </span>
      </td>

      <td className={cn('p-2', dead && 'text-muted-foreground')}>
        {l.label ?? <span className="text-muted-foreground">Không tên</span>}
      </td>

      <td className="text-muted-foreground p-2 text-xs whitespace-nowrap">
        {l.class_label ?? 'cả danh sách'}
      </td>

      <td className="p-2 text-xs whitespace-nowrap">
        <strong className={cn(l.uses >= l.max_uses && 'text-amber-700 dark:text-amber-500')}>
          {l.uses}/{l.max_uses}
        </strong>
      </td>

      <td className="text-muted-foreground p-2 text-xs whitespace-nowrap">
        {fmt(l.expires_at)}
      </td>

      <td className="p-2">
        <div className="flex items-center gap-1.5">
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Địa chỉ link"
            className={cn(
              'border-border w-56 min-w-0 rounded border bg-transparent px-2 py-1 font-mono text-xs',
              dead && 'text-muted-foreground',
            )}
          />
          <button
            type="button"
            onClick={() => void copy()}
            className="border-border hover:bg-accent rounded border px-2 py-1 text-xs font-medium whitespace-nowrap"
          >
            {copied ? 'Đã copy!' : 'Copy'}
          </button>
        </div>
      </td>

      <td className="p-2 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1.5">
          {!dead && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onBlock(l.id)}
              title="Chặn đường vào. Em nào đang làm vẫn thi và nộp bình thường."
              className="border-border hover:bg-accent rounded border px-2 py-1 text-xs font-medium disabled:opacity-50"
            >
              Chặn
            </button>
          )}

          {dead && canReopen(l) && (
            <>
              <select
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                aria-label="Hạn mới khi mở lại"
                className="border-border rounded border bg-transparent px-1.5 py-1 text-xs"
              >
                {EXPIRY_PRESETS.map((p) => (
                  <option key={p.hours} value={p.hours}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => onReopen(l.id, hours)}
                title="Gỡ chặn và gia hạn, giữ NGUYÊN link — link đã gửi cho lớp vào được lại."
                className="bg-primary text-primary-foreground hover:bg-primary/90 rounded px-2 py-1 text-xs font-semibold disabled:opacity-50"
              >
                Mở lại
              </button>
            </>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(l.id)}
            title={
              l.uses > 0
                ? 'Link đã có lượt thi nên không xoá được — chỉ chặn được.'
                : 'Xoá hẳn link (chưa có lượt thi nào).'
            }
            className="text-destructive hover:bg-destructive/10 rounded px-2 py-1 text-xs font-medium disabled:opacity-50"
          >
            Xoá
          </button>
        </div>
      </td>
    </tr>
  )
}
