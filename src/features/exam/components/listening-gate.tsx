/**
 * Cổng vào phần Nghe: preload Part 1 rồi mới cho bấm "Bắt đầu".
 *
 * Là component RIÊNG chứ không phải một đoạn JSX trong `take-exam.tsx`, vì
 * `useAudioPreload` là hook — không gọi được sau các `return` có điều kiện của route.
 */
import { inPlayOrder } from '../audio/listening-timeline'
import { useAudioPreload } from '../audio/use-audio-preload'
import type { ExamSession } from '../exam-types'
import { ListeningStartScreen } from './listening-start-screen'

type Props = {
  session: ExamSession
  starting: boolean
  error: string | null
  onStart: () => void
}

export function ListeningGate({ session, starting, error, onStart }: Props) {
  // Chỉ chờ đoạn ĐẦU TIÊN theo thứ tự phát; 53 đoạn còn lại preload nền lúc đang phát
  // (§6). Chờ hết 21 MB là treo màn hình vài phút trên mạng yếu — và với một-file-mỗi-
  // group thì đoạn đầu chỉ vài chục KB, nên màn hình chờ gần như tức thì.
  const first = inPlayOrder(session.audioSegments)[0]
  const preload = useAudioPreload(first?.path ?? null)

  return (
    <ListeningStartScreen
      examTitle={session.exam.title}
      preload={preload}
      starting={starting}
      error={error}
      onStart={onStart}
    />
  )
}
