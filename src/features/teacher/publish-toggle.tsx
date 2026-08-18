/**
 * Nút mở / rút đề.
 *
 * ─── HAI CHIỀU KHÔNG ĐỐI XỨNG ─────────────────────────────────────────────
 *
 * MỞ đề: bấm là xong. Đề chưa mở thì token không dùng được, nên đây là việc GV làm
 * ngay trước buổi thi và không có gì để mất.
 *
 * RÚT đề: phải xác nhận. Cả ba function của học sinh từ chối token của đề đã rút, nên
 * rút giữa giờ là ĐẨY CẢ LỚP RA NGOÀI ngay lập tức — kể cả em đang làm dở, và bài
 * chưa sync sẽ mất. Đó là việc đúng khi thi xong (§9), là tai hoạ khi bấm nhầm.
 */
import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useSetPublished } from './use-attempts'

type Props = {
  examId: string
  published: boolean
  /** Số em đang thi dở — hiện trong hộp xác nhận để GV biết mình đang cắt ai. */
  inProgressCount?: number
}

export function PublishToggle({ examId, published, inProgressCount = 0 }: Props) {
  const setPublished = useSetPublished()
  const [confirming, setConfirming] = useState(false)
  const error = setPublished.error instanceof Error ? setPublished.error.message : null

  if (!published) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={setPublished.isPending}
          onClick={() => setPublished.mutate({ examId, published: true })}
        >
          {setPublished.isPending ? 'Đang mở…' : 'Mở đề'}
        </Button>
        {error !== null && <span className="text-xs text-destructive">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirming ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(true)}>
          Rút đề
        </Button>
      ) : (
        <Card className="w-full border-destructive/40 bg-destructive/5">
          <CardContent className="space-y-2">
            <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
              <TriangleAlert className="size-4 shrink-0" />
              Rút đề là mọi link ngừng hoạt động NGAY.
            </p>
            <p className="text-xs text-destructive/90">
              {inProgressCount > 0
                ? `${inProgressCount} em đang thi dở sẽ bị đẩy ra ngoài, phần chưa kịp lưu sẽ mất.`
                : 'Hiện không có em nào đang thi dở. Đây là việc đúng khi cả lớp đã nộp xong (§9).'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={setPublished.isPending}
                onClick={() =>
                  setPublished.mutate(
                    { examId, published: false },
                    { onSuccess: () => setConfirming(false) },
                  )
                }
              >
                {setPublished.isPending ? 'Đang rút…' : 'Rút đề'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={setPublished.isPending}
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
