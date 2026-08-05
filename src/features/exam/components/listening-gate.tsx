/**
 * Cổng vào phần Nghe: màn hình dặn dò → chỉnh âm lượng → directions → bắt đầu làm bài.
 *
 * ─── ĐỒNG HỒ CHỈ CHẠY Ở BƯỚC CUỐI ──────────────────────────────────────────
 *
 * `onStart` (→ `start-listening`) chỉ được gọi ở nút CUỐI. Hai bước mở đầu nằm trước
 * mốc đó, nên học sinh ngồi bao lâu cũng không mất giây nào, và F5 giữa chừng chỉ đưa
 * về màn hình đầu — `listening_started_at` vẫn NULL.
 *
 * ─── PRELOAD CHẠY NGẦM TRONG LÚC NGHE MỞ ĐẦU ───────────────────────────────
 *
 * Trước đây nút "Bắt đầu" phải chờ preload xong. Giờ nếu có phần mở đầu thì không cần:
 * học sinh nghe hai đoạn kia trong lúc đoạn Part 1 tải nền, và tới nút CUỐI thì gần
 * như luôn sẵn sàng. Không có phần mở đầu thì giữ nguyên hành vi cũ — vẫn phải chờ.
 *
 * Là component RIÊNG chứ không phải JSX trong `take-exam.tsx`, vì `useAudioPreload` là
 * hook — không gọi được sau các `return` có điều kiện của route.
 */
import { useState } from 'react'
import { inPlayOrder } from '../audio/listening-timeline'
import { useAudioPreload } from '../audio/use-audio-preload'
import type { ExamSession } from '../exam-types'
import { ListeningIntro } from './listening-intro'
import { ListeningStartScreen } from './listening-start-screen'

type Props = {
  session: ExamSession
  starting: boolean
  error: string | null
  onStart: () => void
}

type Step = 'info' | 'volume' | 'directions'

export function ListeningGate({ session, starting, error, onStart }: Props) {
  // Chỉ chờ đoạn ĐẦU TIÊN theo thứ tự phát; 53 đoạn còn lại preload nền lúc đang phát
  // (§6). Chờ hết 21 MB là treo màn hình vài phút trên mạng yếu — và với một-file-mỗi-
  // group thì đoạn đầu chỉ vài chục KB, nên màn hình chờ gần như tức thì.
  const first = inPlayOrder(session.audioSegments)[0]
  const preload = useAudioPreload(first?.path ?? null)

  const volumePath = session.intro?.volumePath ?? null
  const directionsPath = session.intro?.directionsPath ?? null

  // Thiếu file nào thì bỏ bước đó. Không có file nào → luồng y hệt trước khi có tính
  // năng này, nên đề đã nhập vẫn thi được mà không phải làm gì.
  const steps: Step[] = [
    ...(volumePath ? (['volume'] as const) : []),
    ...(directionsPath ? (['directions'] as const) : []),
  ]

  const [step, setStep] = useState<Step>('info')

  const advance = (from: Step) => {
    const next = steps[steps.indexOf(from as Step) + 1]
    if (from === 'info') {
      if (steps.length === 0) return onStart()
      return setStep(steps[0])
    }
    if (next) return setStep(next)
    onStart()
  }

  if (step === 'volume' && volumePath) {
    return (
      <ListeningIntro
        step="volume"
        path={volumePath}
        starting={starting}
        error={error}
        nextLabel="Tiếp tục"
        onNext={() => advance('volume')}
      />
    )
  }

  if (step === 'directions' && directionsPath) {
    return (
      <ListeningIntro
        step="directions"
        path={directionsPath}
        starting={starting}
        error={error}
        nextLabel="Bắt đầu làm bài"
        onNext={() => advance('directions')}
      />
    )
  }

  return (
    <ListeningStartScreen
      examTitle={session.exam.title}
      preload={preload}
      // Có phần mở đầu thì preload chạy ngầm trong lúc nghe — không chặn nút đầu.
      waitForPreload={steps.length === 0}
      hasIntro={steps.length > 0}
      starting={starting}
      error={error}
      onStart={() => advance('info')}
    />
  )
}
