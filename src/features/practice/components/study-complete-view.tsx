import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import { VocabConfirmDialog } from '@/features/vocab/components/vocab-confirm-dialog'
import { cn } from '@/lib/utils'
import type { StudyTally } from '../practice-study-types'

type Props = {
  examId: string
  parts: number[]
  tally: StudyTally | null
  onReset: () => Promise<void>
  onContinue: () => void
}

export function StudyCompleteView({ examId, parts, tally, onReset, onContinue }: Props) {
  const [confirming, setConfirming] = useState(false)
  const remaining = tally ? tally.total - tally.done : 0
  const skippedAll = remaining > 0 && (tally?.done ?? 0) === 0

  return (
    <div className="border-border bg-card mx-auto w-full max-w-xl space-y-4 rounded-2xl border p-6 text-center">
      <CheckCircle2
        aria-hidden
        className={cn('mx-auto size-10', skippedAll ? 'text-muted-foreground' : 'text-emerald-600 dark:text-emerald-400')}
      />
      <h2 className="text-lg font-bold">
        {skippedAll
          ? 'Bạn đã bỏ qua hết các nhóm'
          : remaining > 0
            ? 'Bạn đã xem hết các nhóm'
            : 'Bạn đã làm hết câu của Part đã chọn'}
      </h2>
      {skippedAll && (
        <p className="text-muted-foreground text-sm">
          Chưa có câu nào được kiểm tra. Bấm “Làm tiếp câu chưa làm” để quay lại nhóm đầu tiên.
        </p>
      )}
      {tally && tally.done > 0 && (
        <p className="text-muted-foreground text-sm tabular-nums">
          Phiên này: đúng {tally.correct}/{tally.done} câu
          {remaining > 0 && ` · còn ${remaining} câu chưa làm`}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
        {remaining > 0 && <Button type="button" onClick={onContinue}>Làm tiếp câu chưa làm</Button>}
        <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
          Làm lại từ đầu
        </Button>
        <Link to={`/practice/${examId}/wrong`} className={buttonVariants({ variant: 'outline' })}>
          Xem câu sai
        </Link>
        {remaining === 0 && (
          <Link to={`/practice/${examId}`} className={buttonVariants({ variant: 'default' })}>
            Về trang đề
          </Link>
        )}
      </div>

      <VocabConfirmDialog
        open={confirming}
        title="Làm lại từ đầu?"
        description={`Xoá tiến độ Luyện tập của Part ${parts.join(', ')} để làm lại từ câu đầu. Các lượt Thi thử đã nộp không bị ảnh hưởng.`}
        confirmLabel="Làm lại"
        onConfirm={onReset}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
