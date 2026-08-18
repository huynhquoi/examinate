/**
 * Hub luyện tập — LƯỚI THẺ VUÔNG, mỗi thẻ một đề. Bấm vào thẻ mới sang màn chọn
 * part/full test của đề đó (`PracticeExamDetail`) — hub không còn hiện nút part nào
 * trực tiếp, giữ đúng nghĩa "chọn đề trước, chọn part sau" hai bước rõ ràng.
 *
 * 4 thẻ/hàng ở màn rộng, thu về 2/hàng trên điện thoại (cùng tinh thần responsive
 * đã dùng ở trang thi — chật quá thì tên đề dài không đọc được).
 */
import { FileText, Inbox } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'

type PracticeExamCard = {
  id: string
  title: string
  practiceCount: number
}

type Props = {
  hub: { studentName: string; exams: PracticeExamCard[] }
  onOpenExam: (examId: string) => void
}

export function PracticeHubView({ hub, onOpenExam }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">
        Xin chào, <strong className="text-foreground">{hub.studentName}</strong>. Chọn đề để
        luyện tập.
      </p>

      {hub.exams.length === 0 && (
        <Card className="items-center gap-2 p-6 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">
            Chưa có đề nào mở luyện tập. Hỏi giáo viên nếu bạn nghĩ đây là nhầm lẫn.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {hub.exams.map((exam) => (
          <button
            key={exam.id}
            type="button"
            onClick={() => onOpenExam(exam.id)}
            className="block w-full text-left"
          >
            <Card className="hover:border-primary-soft-border hover:bg-accent aspect-square items-center justify-center gap-2 p-5 text-center transition-colors">
              <FileText className="text-muted-foreground size-6" />
              <span className="line-clamp-3 text-base font-semibold">{exam.title}</span>
              <Badge variant="muted">Đã luyện {exam.practiceCount} lượt</Badge>
            </Card>
          </button>
        ))}
      </div>
    </div>
  )
}
