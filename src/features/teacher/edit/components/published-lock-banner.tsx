/**
 * Banner khoá khi đề đang mở.
 *
 * Ở TRÊN CÙNG, không ở nút Lưu. Để lộ ra lúc bấm Lưu là bắt GV sửa xong mười câu rồi
 * mới nói không lưu được — và mười câu đó mất trắng.
 *
 * Đây chỉ là lớp thứ nhất: `edit_exam_group` từ chối ở tầng DB (`EDIT_PUBLISHED`) và
 * Edge Function trả 409. Client chặn để GV không phí công, không phải để bảo mật.
 */
import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'

export function PublishedLockBanner() {
  return (
    <Card className="border-destructive/40 bg-destructive/10 py-4">
      <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4">
        <Lock className="text-destructive size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-destructive text-sm font-semibold">Đề đang mở — chỉ xem, không sửa</p>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Rút đề xuống ở trang Đề thi rồi quay lại. Rút đề làm token của học sinh ngừng dùng
            được ngay, nên sẽ không ai đang thi giữa chừng.
          </p>
        </div>
        <Link
          to="/teacher/exams"
          className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-3 py-1.5 text-sm font-semibold"
        >
          Tới trang Đề thi
        </Link>
      </CardContent>
    </Card>
  )
}
