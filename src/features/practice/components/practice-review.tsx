/**
 * Xem lại sau khi nộp một lượt luyện tập — dùng `PracticeResultView` chung (phase
 * 03), thay hẳn `ScoreLine` + `AnswerReview` cũ. Xem doc-comment đầu
 * `practice-result-view.tsx` cho lý do component đó dùng chung ở nhiều nơi.
 */
import { Button } from '@/components/ui/button'
import { PracticeResultView } from '@/features/result/practice-result/practice-result-view'
import type { PracticeResult } from '../practice-types'

type Props = {
  result: PracticeResult
  onPracticeAgain: () => void
  onBackToHub: () => void
}

export function PracticeReview({ result, onPracticeAgain, onBackToHub }: Props) {
  return (
    <div className="w-full space-y-4">
      <div className="text-center">
        <h1 className="text-xl font-bold">Đã nộp lượt luyện tập</h1>
      </div>

      <PracticeResultView
        result={result}
        actions={
          <div className="flex justify-center gap-2">
            <Button type="button" variant="outline" onClick={onPracticeAgain}>
              {result.scope === 'full'
                ? 'Luyện lại full test'
                : (result.parts?.length ?? 0) > 1
                  ? 'Luyện lại các part này'
                  : 'Luyện lại part này'}
            </Button>
            <Button type="button" onClick={onBackToHub}>
              Về danh sách
            </Button>
          </div>
        }
      />
    </div>
  )
}
