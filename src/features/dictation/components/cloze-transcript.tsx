/**
 * Render transcript đục lỗ + ô nhập + kiểm tra.
 *
 * `useMemo(buildCloze, [group.id, seed])` — `seed` là state số, nút "Đục lại"
 * tăng nó lên để bốc lại bộ từ khác, KHÔNG reload trang. Đổi ĐOẠN (group khác)
 * dựa vào `key={group.id}` ở nơi gọi (`dictation.tsx`) để remount toàn bộ —
 * `seed`/`answers`/`checked` tự về trạng thái ban đầu, không cần dọn tay.
 *
 * Ô nhập rộng CỐ ĐỊNH (`w-28`), KHÔNG theo độ dài đáp án — rộng theo độ dài là
 * phát lộ số ký tự, biến bài luyện thành trò đếm chữ (phase-03.md, Key Insights).
 * Vẫn dùng `<input>` thô thay vì primitive `Input` — layout inline theo dòng
 * chảy của transcript, `Input` (h-9, chiều rộng mặc định w-full) phá dòng
 * (phase-04.md, Risk Assessment).
 *
 * Component render token (`ClozeTokenView`) ở NGAY TRONG file này thay vì tách
 * `cloze-token.tsx` riêng — phase cho phép tách khi vượt 200 dòng, và gộp lại
 * vẫn dưới ngưỡng đó nên giữ một file cho đỡ phân mảnh (YAGNI).
 */
import { RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { buildCloze, normalizeAnswer } from '@/lib/dictation/blank-transcript'
import type { ClozeToken } from '@/lib/dictation/blank-transcript'
import { cn } from '@/lib/utils'
import type { DictationGroup } from '../dictation-types'

type Props = {
  group: DictationGroup
}

type TokenProps = {
  token: ClozeToken
  /** Chỉ có ý nghĩa khi `token.kind === 'blank'`. */
  value: string
  checked: boolean
  onChange: (value: string) => void
}

function ClozeTokenView({ token, value, checked, onChange }: TokenProps) {
  if (token.kind === 'gap') return <span>{token.text}</span>
  if (token.kind === 'word') return <span>{token.word}</span>

  const isCorrect = checked && normalizeAnswer(value) === normalizeAnswer(token.word)

  return (
    <span className="inline-flex flex-col items-start align-baseline">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'w-28 rounded border px-1 py-0.5 text-sm',
          !checked && 'border-border',
          checked && isCorrect && 'border-success-soft-border bg-success-soft text-success-soft-foreground',
          checked && !isCorrect && 'border-destructive/40 bg-destructive/10 text-destructive',
        )}
      />
      {checked && !isCorrect && <span className="text-destructive text-sm">{token.word}</span>}
    </span>
  )
}

export function ClozeTranscript({ group }: Props) {
  const [seed, setSeed] = useState(0)
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [checked, setChecked] = useState(false)

  // `seed` là trigger CỐ Ý để bốc lại bộ từ khác — `group.transcript` không đổi
  // khi `group.id` giữ nguyên nên không cần thêm vào mảng phụ thuộc.
  const cloze = useMemo(() => buildCloze(group.transcript), [group.id, seed])

  const setAnswer = (index: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [index]: value }))
    // Sửa ô sau khi kiểm → thoát trạng thái đã chấm, tránh nhãn cũ nói dối.
    if (checked) setChecked(false)
  }

  const reshuffle = () => {
    setSeed((s) => s + 1)
    setAnswers({})
    setChecked(false)
  }

  const correctCount = checked
    ? cloze.tokens.filter(
        (t) => t.kind === 'blank' && normalizeAnswer(answers[t.index] ?? '') === normalizeAnswer(t.word),
      ).length
    : 0

  if (cloze.blankCount === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Đoạn này quá ngắn, không đục được từ nào để luyện.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">Đã đục {cloze.blankCount} từ.</p>

      <p className="leading-8 whitespace-pre-wrap">
        {cloze.tokens.map((token, i) => (
          <ClozeTokenView
            key={i}
            token={token}
            value={token.kind === 'blank' ? (answers[token.index] ?? '') : ''}
            checked={checked}
            onChange={(v) => {
              if (token.kind === 'blank') setAnswer(token.index, v)
            }}
          />
        ))}
      </p>

      <div className="flex items-center gap-4">
        <Button type="button" onClick={() => setChecked(true)}>
          Kiểm tra
        </Button>
        <Button type="button" variant="outline" onClick={reshuffle}>
          <RotateCcw />
          Đục lại
        </Button>
        {checked && (
          <span className="text-sm font-medium">
            Đúng {correctCount}/{cloze.blankCount}
          </span>
        )}
      </div>
    </div>
  )
}
