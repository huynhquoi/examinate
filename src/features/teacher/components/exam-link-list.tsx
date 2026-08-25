/**
 * BẢNG mọi link đã tạo cho một đề — kể cả link đã chặn, hết hạn, hết lượt.
 *
 * Không lọc bỏ link chết, và không ẩn URL của chúng: GV cần biết mình đã phát những gì,
 * và cần lấy lại được đúng cái link đã gửi cho lớp để mở lại buổi sau. Một link biến mất
 * khỏi danh sách là một link không ai còn nhớ đã gửi cho ai.
 *
 * Bảng chứ không phải thẻ xếp dọc: cùng khuôn `attempt-status-table.tsx`, và vì việc GV
 * làm ở đây là SO SÁNH theo cột ("link nào còn sống, link nào còn lượt") — mỗi link ba
 * dòng thì năm link đã không quét mắt qua được.
 *
 * `uses/max_uses` là cột riêng: đó là chỗ GV thấy cap đặt quá nhỏ TRƯỚC khi em cuối cùng
 * bị chặn.
 *
 * Từng hàng ở `exam-link-row.tsx` — mỗi hàng có state riêng (đã copy chưa, chọn hạn nào
 * để mở lại), giữ trong file này thì phải quản một Map cho cả bảng.
 */
import { Inbox } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { canReopen, linkState, type LinkRow } from '../exam-link-status'
import { ExamLinkRow } from './exam-link-row'

type Props = {
  links: LinkRow[]
  onBlock: (linkId: string) => void
  onReopen: (linkId: string, hours: number) => void
  onDelete: (linkId: string) => void
  busy: boolean
}

export function ExamLinkList({ links, onBlock, onReopen, onDelete, busy }: Props) {
  const now = Date.now()

  if (links.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 text-center">
          <Inbox className="size-6 text-muted-foreground" />
          <p className="text-sm">Chưa có link nào. Tạo một link ở trên rồi gửi cho lớp.</p>
        </CardContent>
      </Card>
    )
  }

  // Ghi chú đặt DƯỚI BẢNG, không nhắc lại trên từng hàng: trong bảng thì một dòng giải
  // thích mỗi hàng phá luôn cái làm bảng đáng dùng.
  const anyReopenable = links.some((l) => linkState(l, now) !== 'usable' && canReopen(l))
  const anyFull = links.some((l) => linkState(l, now) === 'full')

  return (
    <div className="space-y-1.5">
      <div className="overflow-hidden rounded-xl border-[1.5px] border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Tên link</TableHead>
              <TableHead>Lớp</TableHead>
              <TableHead title="Số em đã vào / số lượt tối đa">Lượt</TableHead>
              <TableHead title="Hạn VÀO. Không phải hạn làm bài.">Hạn vào</TableHead>
              <TableHead>Link gửi học sinh</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {links.map((l) => (
              <ExamLinkRow
                key={l.id}
                link={l}
                now={now}
                busy={busy}
                onBlock={onBlock}
                onReopen={onReopen}
                onDelete={onDelete}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      {anyReopenable && (
        <p className="text-sm text-muted-foreground">
          <strong>Mở lại</strong> giữ nguyên chính link đó, nên link đã gửi cho lớp vào được
          lại. Gia hạn chỉ mở cửa vào — không cộng giờ làm bài cho em nào.
        </p>
      )}
      {anyFull && (
        <p className="text-sm text-muted-foreground">
          Link <strong>hết lượt</strong> thì gia hạn không thêm được lượt nào. Cần cho thêm em
          vào thì tạo link mới.
        </p>
      )}
    </div>
  )
}
