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
import type { VariantProps } from 'class-variance-authority'
import { Ban, Copy, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, type badgeVariants } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableCell, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { canReopen, LINK_STATE_LABEL, linkState, type LinkRow, type LinkState } from '../exam-link-status'
import { EXPIRY_PRESETS } from '../use-exam-links'

const linkFor = (slug: string) => `${window.location.origin}/j/${slug}`

/**
 * Bảng ánh xạ trạng thái link → variant `Badge`, viết MỘT LẦN ở đây thay vì rải `if`
 * màu qua từng chỗ dùng (Key Insight #3, phase 05 — file này có nhiều biến thể trạng
 * thái nhất app).
 *
 * `full` và `expired` CÙNG dùng `muted`: cả hai đều là "hết khả năng nhận thêm em vào"
 * chứ không phải một QUYẾT ĐỊNH của GV như `revoked` (`destructive`, "đã chặn"). 6
 * variant Badge hiện có (phase 01) không có màu "cảnh báo nhẹ" thứ năm — nhãn
 * `LINK_STATE_LABEL` bên cạnh ("Hết hạn" / "Hết lượt") đã đủ phân biệt hai trạng thái
 * này mà không cần thêm màu.
 */
const LINK_STATE_VARIANT: Record<
  LinkState,
  NonNullable<VariantProps<typeof badgeVariants>['variant']>
> = {
  usable: 'success',
  revoked: 'destructive',
  expired: 'muted',
  full: 'muted',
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
  const atCap = l.uses >= l.max_uses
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
    <TableRow>
      <TableCell>
        <Badge variant={LINK_STATE_VARIANT[state]}>{LINK_STATE_LABEL[state]}</Badge>
      </TableCell>

      <TableCell className={cn(dead && 'text-muted-foreground')}>
        {l.label ?? <span className="text-muted-foreground">Không tên</span>}
      </TableCell>

      <TableCell className="text-xs text-muted-foreground">
        {l.class_label ?? 'cả danh sách'}
      </TableCell>

      <TableCell className="text-xs">
        <strong className={cn(atCap && 'text-destructive')}>
          {l.uses}/{l.max_uses}
        </strong>
      </TableCell>

      <TableCell className="text-xs text-muted-foreground">{fmt(l.expires_at)}</TableCell>

      <TableCell>
        <div className="flex items-center gap-1.5">
          <Input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Địa chỉ link"
            className={cn('h-8 w-56 min-w-0 font-mono text-xs', dead && 'text-muted-foreground')}
          />
          <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
            <Copy />
            {copied ? 'Đã copy!' : 'Copy'}
          </Button>
        </div>
      </TableCell>

      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1.5">
          {!dead && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onBlock(l.id)}
              title="Chặn đường vào. Em nào đang làm vẫn thi và nộp bình thường."
            >
              <Ban />
              Chặn
            </Button>
          )}

          {dead && canReopen(l) && (
            <>
              <select
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                aria-label="Hạn mới khi mở lại"
                className="h-8 rounded-md border border-input bg-transparent px-1.5 text-xs outline-none"
              >
                {EXPIRY_PRESETS.map((p) => (
                  <option key={p.hours} value={p.hours}>
                    {p.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => onReopen(l.id, hours)}
                title="Gỡ chặn và gia hạn, giữ NGUYÊN link — link đã gửi cho lớp vào được lại."
              >
                <RotateCcw />
                Mở lại
              </Button>
            </>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10"
            disabled={busy}
            onClick={() => onDelete(l.id)}
            title={
              l.uses > 0
                ? 'Link đã có lượt thi nên không xoá được — chỉ chặn được.'
                : 'Xoá hẳn link (chưa có lượt thi nào).'
            }
          >
            <Trash2 />
            Xoá
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}
