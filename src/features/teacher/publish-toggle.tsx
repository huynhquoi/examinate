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
        <button
          type="button"
          disabled={setPublished.isPending}
          onClick={() => setPublished.mutate({ examId, published: true })}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {setPublished.isPending ? 'Đang mở…' : 'Mở đề'}
        </button>
        {error !== null && <span className="text-destructive text-xs">{error}</span>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm"
        >
          Rút đề
        </button>
      ) : (
        <div className="border-destructive/40 bg-destructive/10 w-full space-y-2 rounded-lg border p-3">
          <p className="text-destructive text-sm font-medium">
            Rút đề là mọi link ngừng hoạt động NGAY.
          </p>
          <p className="text-destructive/90 text-xs">
            {inProgressCount > 0
              ? `${inProgressCount} em đang thi dở sẽ bị đẩy ra ngoài, phần chưa kịp lưu sẽ mất.`
              : 'Hiện không có em nào đang thi dở. Đây là việc đúng khi cả lớp đã nộp xong (§9).'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={setPublished.isPending}
              onClick={() =>
                setPublished.mutate(
                  { examId, published: false },
                  { onSuccess: () => setConfirming(false) },
                )
              }
              className="bg-destructive text-destructive-foreground rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
            >
              {setPublished.isPending ? 'Đang rút…' : 'Rút đề'}
            </button>
            <button
              type="button"
              disabled={setPublished.isPending}
              onClick={() => setConfirming(false)}
              className="border-border hover:bg-accent rounded-lg border px-3 py-1.5 text-sm"
            >
              Thôi
            </button>
          </div>
          {error !== null && <p className="text-destructive text-xs">{error}</p>}
        </div>
      )}
    </div>
  )
}
