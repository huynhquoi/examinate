/**
 * Media của MỘT đoạn — `DictationPlayer` (audio native `<audio controls>`) và
 * `DictationImage` (ảnh nếu có, chủ yếu Part 1: mô tả bức ảnh, không có ảnh thì không
 * biết đang mô tả cái gì — CLAUDE.md §3, ảnh được phép ở MỌI part; tách riêng để nơi
 * gọi đặt ảnh cạnh ô điền từ). KHÔNG tái dùng
 * `useSequentialAudio`/`useListeningPlayback` (`src/features/exam/audio/**`): bộ
 * đó xây để KHÔNG cho tua/dừng, nối liền 54 file theo một mốc offset — đúng
 * NGƯỢC với luyện nghe, nơi nghe lại một câu năm lần là chính việc
 * (phase-03.md, Key Insights). Một thẻ `<audio controls>` là đủ, và ngắn hơn.
 *
 * `controls` GIỮ NGUYÊN ở phase 04 (redesign) dù CLAUDE.md §6 ẩn native controls
 * cho MÀN THI — ở đây tương đương "trang xem lại" (§8: bật `controls`), không
 * phải màn thi. Đừng xoá `controls` khỏi `<audio>` này.
 *
 * Component KHÔNG tự đặt `key` — nơi gọi (`routes/dictation-group-doing.tsx`, phase
 * 02) ép remount đổi đoạn bằng cách đặt `key={groupId}` lên CẢ SUBTREE làm bài (bọc
 * ngoài component này), KHÔNG đặt `key` riêng lẻ lên component này. Rải cùng một
 * `key` lên nhiều phần tử JSX cùng cấp (bản `routes/dictation.tsx` cũ làm vậy) là
 * đúng bug đã sửa ở đó — đọc doc-comment đầu `dictation-group-doing.tsx`.
 *
 * [Red Team #14] Signed URL audio TTL 3 giờ — dài hơn khung 2 tiếng của bài thi
 * thật mà pattern `signMediaPaths` vốn được thiết kế cho, và tab `/dictation` để
 * mở lâu hơn TTL là kịch bản thật (không phải giả định). `onError` gọi
 * `onAudioError` để nơi gọi xin lại URL mới qua `dictationStart` (làm mới CẢ
 * ảnh lẫn audio), KHÔNG bắt học sinh tự F5.
 */
import { mediaUrl } from '@/features/exam/exam-api'
import type { DictationGroup } from '../dictation-types'

type Props = {
  group: DictationGroup
  onAudioError: () => void
}

export function DictationPlayer({ group, onAudioError }: Props) {
  return (
    <div className="border-border bg-card rounded-xl border-[1.5px] p-4">
      {group.audioPath === null ? (
        // Group thiếu file trong bucket — transcript vẫn luyện đọc-điền được,
        // chỉ mất nút phát (phase 02, `signMediaPaths` bỏ qua path thiếu, không ném).
        <p className="text-muted-foreground text-sm">Đoạn này chưa có file nghe.</p>
      ) : (
        <audio
          controls
          preload="metadata"
          src={mediaUrl(group.audioPath)}
          onError={onAudioError}
          className="w-full"
        >
          Trình duyệt của bạn không hỗ trợ phát audio.
        </audio>
      )}
    </div>
  )
}

/**
 * Ảnh của đoạn (Part 1, graphic Part 3/4) — TÁCH khỏi `DictationPlayer` để trang làm
 * bài đặt nó ở cột PHẢI, cạnh ô điền từ (yêu cầu GV 2026-09-29: ảnh full-width quá to).
 * Nơi gọi chỉ mount khi `imagePath !== null`. `onError` → xin lại signed URL, cùng
 * đường với audio ([Red Team #14] ở trên).
 */
export function DictationImage({ imagePath, onError }: { imagePath: string; onError: () => void }) {
  return (
    <img
      src={mediaUrl(imagePath)}
      alt=""
      onError={onError}
      className="border-border max-h-[45vh] w-full rounded-lg border-[1.5px] object-contain md:max-h-[80vh]"
    />
  )
}
