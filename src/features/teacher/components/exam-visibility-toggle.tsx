import { useState } from 'react'
import { EyeOff, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useSetExamDisabled } from '../use-exams'

type Props = {
  examId: string
  disabled: boolean
  confirming?: boolean
  onConfirmingChange?: (value: boolean) => void
  hideTrigger?: boolean
}

export function ExamVisibilityToggle({
  examId,
  disabled,
  confirming: confirmingProp,
  onConfirmingChange,
  hideTrigger = false,
}: Props) {
  const setDisabled = useSetExamDisabled()
  const [confirmingState, setConfirmingState] = useState(false)
  const confirming = confirmingProp ?? confirmingState
  const setConfirming = onConfirmingChange ?? setConfirmingState
  const error = setDisabled.error instanceof Error ? setDisabled.error.message : null

  if (disabled) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {!confirming ? (
          hideTrigger ? null : (
            <Button type="button" size="sm" onClick={() => setConfirming(true)}>
              Hiện đề
            </Button>
          )
        ) : (
          <Card className="w-full border-destructive/40 bg-destructive/5">
            <CardContent className="space-y-2">
              <p className="flex items-start gap-1.5 text-sm font-medium text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                Học viên đã định danh sẽ thấy đề, đáp án, giải thích và transcript.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={setDisabled.isPending}
                  onClick={() =>
                    setDisabled.mutate(
                      { examId, disabled: false },
                      { onSuccess: () => setConfirming(false) },
                    )
                  }
                >
                  {setDisabled.isPending ? 'Đang hiện…' : 'Tôi hiểu, vẫn hiện'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={setDisabled.isPending}
                  onClick={() => setConfirming(false)}
                >
                  Thôi
                </Button>
              </div>
              {error !== null && <p className="text-sm text-destructive">{error}</p>}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  if (hideTrigger) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={setDisabled.isPending}
        onClick={() => setDisabled.mutate({ examId, disabled: true })}
      >
        <EyeOff />
        {setDisabled.isPending ? 'Đang ẩn…' : 'Ẩn đề'}
      </Button>
      {error !== null && <span className="text-sm text-destructive">{error}</span>}
    </div>
  )
}
