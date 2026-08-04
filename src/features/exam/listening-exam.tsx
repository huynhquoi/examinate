/**
 * Màn hình làm bài Listening (Part 1–4).
 *
 * Dùng lại NGUYÊN VẸN `useAnswerStore` / `useAnswerSync` / `useExamTimer` của phase
 * 05 — chúng đã trung tính với section. Phần thêm ở đây chỉ là lớp audio.
 *
 * KHÔNG có nút nộp bài: hết 45 phút thì tự sang phần Đọc (§6), nộp là việc của
 * cuối phần Đọc.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DevSkipListeningButton } from './dev-skip-listening-button'
import { LISTENING_PARTS } from '@/lib/toeic-constants'
import type { AnswerOption } from './answer-storage'
import type { ExamSession } from './exam-types'
import { computeClockSkewMs, serverNowMs } from './timer-math'
import { useAnswerStore } from './use-answer-store'
import { useAnswerSync } from './use-answer-sync'
import { useExamTimer } from './use-exam-timer'
import { useSequentialAudio } from './audio/use-sequential-audio'
import { useStallDetector } from './audio/use-stall-detector'
import { ListeningHeader } from './components/listening-header'
import { QuestionGroup } from './components/question-group'

const LISTENING = new Set<number>(LISTENING_PARTS)

type Props = {
  token: string
  session: ExamSession
  /** Hết giờ Nghe → caller fetch lại để lấy nội dung phần Đọc. */
  onSectionEnd: () => void
}

export function ListeningExam({ token, session, onSectionEnd }: Props) {
  const store = useAnswerStore(session.attemptId, session.savedAnswers)
  const sync = useAnswerSync(token, store)

  const questions = useMemo(
    () => session.questions.filter((q) => LISTENING.has(q.part)),
    [session.questions],
  )
  const groups = useMemo(
    () => session.groups.filter((g) => LISTENING.has(g.part)),
    [session.groups],
  )

  // ── Offset audio theo giờ SERVER ──────────────────────────────────────────
  //
  // Đo lệch đồng hồ MỘT LẦN (máy học sinh có thể sai giờ), rồi suy offset hiện tại
  // từ mốc server đã cho. Không tích luỹ `currentTime`: chuyển tab / iOS Safari tự
  // pause đều làm playback lệch khỏi wall-clock, mà wall-clock mới là nguồn sự thật (§6).
  const skewRef = useRef<number | null>(null)
  if (skewRef.current === null) {
    skewRef.current = computeClockSkewMs(session.timing.serverNow, Date.now())
  }
  const fetchedAtServerMs = useRef(new Date(session.timing.serverNow).getTime())
  const baseOffsetRef = useRef(session.timing.listeningOffsetSeconds ?? 0)
  /** Credit đã được tính vào `baseOffsetRef`. Tăng thêm → offset đúng lùi lại. */
  const creditRef = useRef(session.timing.stallCreditSeconds)

  const offsetAt = useCallback(() => {
    const elapsed = Math.floor(
      (serverNowMs(Date.now(), skewRef.current ?? 0) - fetchedAtServerMs.current) / 1000,
    )
    return Math.max(0, baseOffsetRef.current + elapsed)
  }, [])

  // Timeline do SERVER dựng (`session-payload.ts`), đã theo thứ tự phát. Client không
  // tự suy ra từ `groups`: ở `not_started` payload lọc hết group nên sẽ không có gì.
  const audio = useSequentialAudio(session.audioSegments, offsetAt)

  /**
   * Được bù thêm N giây → vị trí audio đúng LÙI LẠI N giây.
   *
   * Không trừ thì sau một lần nghẽn, `offsetAt` sẽ vượt vị trí thật và bộ chặn tua
   * kéo audio về phía trước — làm học sinh mất đúng đoạn vừa bị nghẽn, tức là bù
   * xong rồi lấy lại.
   */
  const onCredit = useCallback((newTotal: number) => {
    const delta = newTotal - creditRef.current
    if (delta <= 0) return
    creditRef.current = newTotal
    baseOffsetRef.current = Math.max(0, baseOffsetRef.current - delta)
  }, [])

  useStallDetector(token, audio.refs, audio.currentPart !== null, onCredit)

  // ── Hết giờ / hết audio → sang phần Đọc ───────────────────────────────────
  const [ended, setEnded] = useState(false)
  const endSection = useCallback(() => setEnded(true), [])

  const timer = useExamTimer(session.timing.listeningDeadline, session.timing.serverNow, endSection)

  // Audio hết trước deadline (đề ngắn, hoặc resume vào cuối) → cũng chuyển.
  useEffect(() => {
    if (audio.finished) endSection()
  }, [audio.finished, endSection])

  /**
   * ─── HỎI LẠI CHO TỚI KHI SERVER ĐỒNG Ý, KHÔNG PHẢI HỎI MỘT LẦN ─────────────
   *
   * Bản đầu gọi `onSectionEnd()` đúng MỘT lần rồi chốt bằng một ref. Nó kẹt VĨNH
   * VIỄN: đồng hồ client về 00:00 sớm hơn deadline server vài trăm ms (lệch giờ máy,
   * độ trễ mạng, làm tròn xuống giây), nên `start-attempt` vẫn trả `listening` —
   * và cờ one-shot đã bật thì không còn ai hỏi lại. Học sinh ngồi mãi ở màn hình
   * "Đang chuyển sang phần Đọc…". Đã quan sát trực tiếp trên browser.
   *
   * Chuyển section là việc phụ thuộc TRẠNG THÁI SERVER, nên phải hỏi lại tới khi
   * server đổi ý. Component này tự unmount khi cha nhận `phase: 'reading'`, nên vòng
   * lặp tự dừng — không cần điều kiện thoát riêng.
   */
  useEffect(() => {
    if (!ended) return
    let cancelled = false

    // Đẩy nốt đáp án phần Nghe TRƯỚC khi rời section — đây là trigger "chuyển
    // section" trong 5 trigger của §7, và nó KHÔNG tự xảy ra.
    void sync.flush().finally(() => {
      if (!cancelled) onSectionEnd()
    })

    const id = window.setInterval(() => onSectionEnd(), 2000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [ended, onSectionEnd, sync])

  /**
   * ── Bắt đầu phát ─────────────────────────────────────────────────────────
   *
   * Tự phát được ở LẦN VÀO ĐẦU: `start-listening` vừa được bấm nên document có user
   * gesture, `play()` hợp lệ với autoplay policy.
   *
   * SAU KHI TẢI LẠI TRANG thì KHÔNG: gesture nằm ở document trước, document mới không có
   * gesture nào → `play()` bị chặn và reject. Bản đầu chỉ `setAudioError(true)` và dừng
   * ở đó, nên học sinh F5 giữa phần Nghe là mắc kẹt với một thông báo lỗi không có lối
   * ra, trong lúc đồng hồ vẫn chạy. Vì thế có nút "Nghe tiếp" ở header — chính cú bấm
   * đó là gesture còn thiếu.
   */
  const startedRef = useRef(false)
  const [audioError, setAudioError] = useState(false)
  const playFromServerPosition = useCallback(() => {
    void audio
      .start()
      .then(() => setAudioError(false))
      .catch(() => setAudioError(true))
  }, [audio])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    playFromServerPosition()
  }, [playFromServerPosition])

  /**
   * TỰ PHÁT LẠI ở cú tương tác đầu tiên — không cần nút riêng.
   *
   * Autoplay policy chặn `play()` khi document chưa có gesture, nhưng nó nhận BẤT KỲ
   * gesture nào. Nên không cần bắt học sinh đi tìm một cái nút: cú bấm kế tiếp — chọn
   * một đáp án, gõ một phím, chạm màn hình — đã là gesture đó.
   *
   * KHÔNG phải đường cheat: `start()` luôn seek tới vị trí SERVER đang tính, nên gọi
   * lại không phát lại đoạn đã qua; và không tương tác gì thì chỉ mất thời gian nghe của
   * chính mình, vì đồng hồ nằm ở server.
   *
   * Không dùng `{ once: true }`: nếu `play()` vẫn bị từ chối thì `audioError` giữ nguyên
   * `true`, effect KHÔNG chạy lại, và `once` đã tháo listener — mất luôn cơ hội thứ hai.
   */
  useEffect(() => {
    if (!audioError) return
    const resume = () => playFromServerPosition()
    const events = ['pointerdown', 'keydown', 'touchstart'] as const
    for (const e of events) document.addEventListener(e, resume)
    return () => {
      for (const e of events) document.removeEventListener(e, resume)
    }
  }, [audioError, playFromServerPosition])

  const onSelect = useCallback(
    (questionId: string, option: AnswerOption) => store.select(questionId, option),
    [store],
  )

  const answeredCount = questions.filter((q) => store.answers[q.id] !== undefined).length
  /**
   * ĐÚNG MỘT group: group của đoạn audio đang phát.
   *
   * Part 1/2 → 1 câu; Part 3/4 → 3 câu của đoạn hội thoại đó. Đây là thứ mà cấu trúc
   * một-file-mỗi-group mở ra: trước đây audio là băng liền 45 phút nên app chỉ biết
   * "đang ở part nào" và phải hiện cả 25 câu Part 2 một lúc — học sinh mất chỗ là mất
   * luôn, giữa bài thi.
   */
  const currentGroups = groups.filter((g) => g.id === audio.currentGroupId)

  return (
    <div className="min-h-svh">
      {/*
        Hai element luân phiên: đang phát cái này thì cái kia đã preload đoạn sau.
        `controls` KHÔNG bật, `controlsList="nodownload"` — không tua, không tải về.
        Chặn tua thật nằm ở `use-sequential-audio` (đối chiếu với giờ server).
      */}
      <audio ref={audio.refs[0]} preload="auto" controlsList="nodownload" hidden />
      <audio ref={audio.refs[1]} preload="auto" controlsList="nodownload" hidden />

      <ListeningHeader
        title={session.exam.title}
        currentPart={audio.currentPart}
        secondsRemaining={timer.secondsRemaining}
        syncStatus={sync.status}
        lastSyncedAt={sync.lastSyncedAt}
        storageAvailable={store.storageAvailable}
        answeredCount={answeredCount}
        totalCount={questions.length}
        audioError={audioError}
      />

      <main className="mx-auto max-w-[90vw] space-y-4 p-3 sm:p-4">
        {/*
          Chỉ hiện group của đoạn ĐANG PHÁT. Hiện nhiều hơn là mời học sinh đọc trước
          câu của đoạn sau trong lúc đoạn này còn đang chạy.
        */}
        {currentGroups.map((g) => (
          <QuestionGroup
            key={g.id}
            group={g}
            questions={questions.filter((q) => q.group_id === g.id)}
            answers={store.answers}
            onSelect={onSelect}
          />
        ))}

        {/*
          Lối tắt dev. `onSectionEnd` là đúng hàm cần gọi: nó đã có vòng thử lại mỗi 2
          giây tới khi trang cha đọc lại trạng thái từ server và chuyển sang phần Đọc.
        */}
        <DevSkipListeningButton token={token} onSkipped={onSectionEnd} />

        {audio.currentPart === null && (
          <p className="text-muted-foreground py-8 text-center text-sm">
            Đang chuyển sang phần Đọc…
          </p>
        )}
      </main>
    </div>
  )
}
