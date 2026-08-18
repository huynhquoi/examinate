/**
 * Công tắc luyện tập của một đề.
 *
 * ─── XÁC NHẬN Ở CHIỀU BẬT, NGƯỢC `PublishToggle` ───────────────────────────
 *
 * Ở `PublishToggle` việc nguy hiểm là RÚT đề (đẩy cả lớp đang thi ra ngoài), nên hộp
 * xác nhận nằm ở chiều rút. Ở đây ngược hẳn: TẮT luyện tập không hại ai — không ai
 * đang mất gì, lượt đang làm vẫn nộp được (`grade_practice_attempt` không kiểm
 * `practice_enabled`) — còn BẬT là mở đáp án 200 câu cho cả roster ngay khi luyện
 * xong. Hộp xác nhận PHẢI ở chiều BẬT. Copy nguyên `PublishToggle` rồi đổi nhãn là
 * làm sai đúng chỗ nguy hiểm.
 *
 * ─── CÂU CHỮ CẢNH BÁO RẼ THEO `isPublished` ─────────────────────────────────
 *
 * Đề đã đóng là ca dùng chính (câu bình thường). Đề đang mở thi thì bật luyện tập là
 * phát đáp án cho lớp trong lúc còn có em chưa nộp — nền `destructive`, nhãn nút đổi
 * thành "Tôi hiểu, vẫn bật". Một câu chung cho cả hai ca là hoặc quá nhẹ, hoặc kêu sói.
 *
 * Redesign (phase 05) được phép làm cảnh báo NỔI HƠN bằng icon `TriangleAlert` — nhưng
 * NGUYÊN VĂN cả hai câu cảnh báo phải giữ, không rút gọn, không giấu sau tooltip (§9).
 */
import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useSetPracticeEnabled } from '../use-practice-toggle'

type Props = {
  examId: string
  practiceEnabled: boolean
  isPublished: boolean
}

export function PracticeToggle({ examId, practiceEnabled, isPublished }: Props) {
  const setPracticeEnabled = useSetPracticeEnabled()
  const [confirming, setConfirming] = useState(false)
  const error =
    setPracticeEnabled.error instanceof Error ? setPracticeEnabled.error.message : null

  if (practiceEnabled) {
    return (
      <div className="flex w-full flex-wrap items-center gap-2">
        <Badge variant="success">Đang mở luyện tập</Badge>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={setPracticeEnabled.isPending}
          onClick={() => setPracticeEnabled.mutate({ examId, practiceEnabled: false })}
        >
          {setPracticeEnabled.isPending ? 'Đang tắt…' : 'Tắt luyện tập'}
        </Button>
        {/* Thường trực — không phải hộp xác nhận: bắt được ca "bật rồi quên tắt" mà
            badge ở /teacher/exams chỉ bắt được nếu GV chịu ghé qua đó. */}
        {isPublished && (
          <p className="flex w-full items-start gap-1.5 rounded-lg bg-destructive/10 p-2 text-xs text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Đề đang mở thi VÀ đang mở luyện tập — đáp án đã lộ cho cả roster trong lúc lớp còn
            có em chưa nộp.
          </p>
        )}
        {error !== null && <span className="text-xs text-destructive">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirming ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
          Mở luyện tập
        </Button>
      ) : (
        <Card
          className={cn('w-full', isPublished && 'border-destructive/40 bg-destructive/5')}
        >
          <CardContent className="space-y-2">
            <p
              className={cn(
                'flex items-start gap-1.5 text-sm',
                isPublished && 'font-medium text-destructive',
              )}
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              {isPublished
                ? 'Đề này đang mở thi. Bật luyện tập là phát đáp án, và nếu đề có phần nghe ' +
                  'Part 3/4, phát luôn transcript qua mục Luyện nghe điền từ, cho lớp trong ' +
                  'lúc còn có em chưa nộp. Đóng đề trước, hoặc chọn đề khác.'
                : 'Bật luyện tập nghĩa là mọi em trong danh sách xem được đáp án và giải thích ' +
                  'của đề này ngay sau khi luyện, VÀ (nếu đề có phần nghe Part 3/4) xem được ' +
                  'luôn transcript qua mục Luyện nghe điền từ — không cần bạn mở gì thêm.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={isPublished ? 'destructive' : 'default'}
                size="sm"
                disabled={setPracticeEnabled.isPending}
                onClick={() =>
                  setPracticeEnabled.mutate(
                    { examId, practiceEnabled: true },
                    { onSuccess: () => setConfirming(false) },
                  )
                }
              >
                {setPracticeEnabled.isPending
                  ? 'Đang mở…'
                  : isPublished
                    ? 'Tôi hiểu, vẫn bật'
                    : 'Mở luyện tập'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={setPracticeEnabled.isPending}
                onClick={() => setConfirming(false)}
              >
                Thôi
              </Button>
            </div>
            {error !== null && <p className="text-xs text-destructive">{error}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
