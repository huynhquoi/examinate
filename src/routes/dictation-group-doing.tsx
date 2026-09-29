/**
 * `/dictation/:examId/:groupId` — trang làm bài nghe điền từ của MỘT đoạn.
 *
 * BUG ĐÃ SỬA (screenshot người dùng: ảnh + `<audio>` + transcript của đoạn CŨ còn
 * hiện phía TRÊN hub `/dictation` sau khi rời trang): bản `routes/dictation.tsx` cũ
 * render `<DictationPlayer key={screen.group.id}/>` và `<ClozeTranscript
 * key={screen.group.id}/>` là HAI PHẦN TỬ CON CÙNG CẤP mang CÙNG MỘT giá trị `key`.
 * React coi children cùng cấp (kể cả liệt kê thẳng trong JSX, không chỉ qua `.map()`)
 * là một danh sách được so khớp theo `key`; hai fiber cũ trùng key ghi đè nhau trong
 * bảng tra của thuật toán reconcile — fiber bị ghi đè (`DictationPlayer`) không còn
 * khớp được với bất kỳ fiber mới nào (kiểu component khác `ClozeTranscript`) VÀ cũng
 * không nằm trong danh sách "xoá phần dư" cuối cùng → mồ côi, DOM của nó ở lại ngoài
 * tầm quản lý của React.
 *
 * SỬA: đặt DUY NHẤT một `key={groupId}` ở MỘT cấp — lên component con
 * `DictationGroupAttempt` bên dưới — thay vì rải `key` trùng nhau lên nhiều phần tử
 * cùng cấp bên trong nó. Đổi đoạn → toàn bộ `DictationGroupAttempt` (guard, dialog,
 * player, transcript) unmount/mount lại SẠCH, không còn phần tử con nào cần tự mang
 * `key` nữa (mỗi component chỉ xuất hiện đúng một lần trong subtree, không phải danh
 * sách lặp). Đã `grep` `src/features/dictation` — không còn chỗ nào khác rải trùng
 * `key` lên các phần tử JSX cùng cấp.
 *
 * `groupId` không khớp `group` nào trong `groups` (đổi đề vừa lúc, gõ tay URL sai) →
 * `<Navigate/>` về index NGAY, TRƯỚC KHI `DictationGroupAttempt` (nơi gắn
 * `useLeaveAttemptGuard`) kịp mount — Requirements phase-02.md.
 *
 * Guard rời trang LUÔN BẬT (user chốt — plan.md "Trục chung" #3): không có nút back
 * nào trong trang này (`PageHeader` chỉ còn tiêu đề, KHÔNG có `back`) — mọi lối rời
 * (sidebar, Back, gõ URL khác) đều qua `useLeaveAttemptGuard` + `LeaveAttemptConfirmDialog`.
 * KHÔNG tự `play()` audio lúc mount (CLAUDE.md §6) — `DictationPlayer` chỉ render
 * `<audio controls>`, học sinh tự bấm play.
 *
 * Bố cục (yêu cầu GV 2026-09-29): audio full-width trên cùng. Đoạn CÓ ảnh → từ `md`
 * chia 2 cột 1-1, ô điền từ trái / ảnh phải (ảnh sticky, transcript dài vẫn thấy ảnh);
 * mobile xếp dọc, ảnh lên trên. Đoạn KHÔNG ảnh → ô điền từ full-width như cũ.
 */
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { ClozeTranscript } from '@/features/dictation/components/cloze-transcript'
import { DictationImage, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { useDictationExamOutlet } from '@/features/dictation/dictation-exam-outlet-context'
import type { DictationGroup, DictationResult } from '@/features/dictation/dictation-types'
import { useDictationGroupAttempt } from '@/features/dictation/use-dictation-group-attempt'

type AttemptProps = {
  examId: string
  examTitle: string
  identityToken: string
  group: DictationGroup
  onAudioError: () => void
}

function DictationGroupAttempt({ examId, examTitle, identityToken, group, onAudioError }: AttemptProps) {
  const navigate = useNavigate()
  const { allowLeave, dialogProps } = useLeaveAttemptGuard()

  const attempt = useDictationGroupAttempt(identityToken, examId, group, (result: DictationResult) => {
    allowLeave()
    navigate(`/dictation/${examId}/${group.id}/result`, {
      replace: true,
      state: { groupId: group.id, result },
    })
  })

  const cloze = (
    <ClozeTranscript markedText={group.markedText} answers={attempt.answers} onAnswerChange={attempt.setAnswer} />
  )

  return (
    <div className="w-full space-y-4">
      <PageHeader title={examTitle} />
      <DictationPlayer group={group} onAudioError={onAudioError} />
      {group.imagePath === null ? (
        cloze
      ) : (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <div className="order-2 min-w-0 md:order-1">{cloze}</div>
          <div className="order-1 md:sticky md:top-4 md:order-2">
            <DictationImage imagePath={group.imagePath} onError={onAudioError} />
          </div>
        </div>
      )}
      {attempt.submitError !== null && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{attempt.submitError}</p>
      )}
      <Button type="button" onClick={attempt.submit} disabled={attempt.pending}>
        {attempt.pending ? 'Đang nộp…' : 'Nộp bài'}
      </Button>
      <LeaveAttemptConfirmDialog {...dialogProps} />
    </div>
  )
}

export function DictationGroupDoing() {
  const { groupId = '' } = useParams()
  const { examId, examTitle, groups, identityToken, refreshAudioUrls } = useDictationExamOutlet()
  const group = groups.find((g) => g.id === groupId)

  if (group === undefined) {
    return <Navigate to={`/dictation/${examId}`} replace />
  }

  return (
    <DictationGroupAttempt
      key={groupId}
      examId={examId}
      examTitle={examTitle}
      identityToken={identityToken}
      group={group}
      onAudioError={() => refreshAudioUrls(examId)}
    />
  )
}
