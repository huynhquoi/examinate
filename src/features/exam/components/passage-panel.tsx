/**
 * Đoạn văn của Part 6 / Part 7, và ảnh của Part 1 / Part 7.
 *
 * `passages` là JSONB array chứ không phải một cột text — Part 7 có double và
 * triple passage (§4). Render lần lượt, có nhãn khi từ 2 đoạn để học sinh biết
 * "theo email thứ hai" là đoạn nào.
 */
import { useState } from 'react'
import { mediaUrl } from '../exam-api'

type Props = {
  passages: string[]
  imagePath: string | null
  part: number
}

export function PassagePanel({ passages, imagePath, part }: Props) {
  /**
   * Ảnh tải lỗi phải NÓI RA.
   *
   * Signed URL hết TTL, mạng chập, file lỗi trong bucket → `<img>` mặc định hiện
   * một ô trắng im lặng. Với Part 1 (chỉ có ảnh, không có text) và Part 7 dạng crop,
   * ô trắng đó nghĩa là câu hỏi KHÔNG THỂ làm được — và học sinh không biết là do
   * máy mình hay do đề. Nói thẳng để em ấy tải lại trang hoặc gọi giáo viên, thay vì
   * đoán mò trong lúc đồng hồ vẫn chạy.
   */
  const [imageFailed, setImageFailed] = useState(false)

  const hasPassages = passages.length > 0
  if (!hasPassages && imagePath === null) return null

  return (
    <div className="space-y-4">
      {imagePath !== null && !imageFailed && (
        <img
          // `mediaUrl` ghép base URL — `image_path` là đường dẫn TƯƠNG ĐỐI kèm
          // token signed, gán thẳng vào src sẽ 404.
          src={mediaUrl(imagePath)}
          alt={`Hình minh hoạ Part ${part}`}
          // Part 1 và Part 7 crop thành ảnh vì layout mang nghĩa (§5) — đừng
          // giới hạn chiều cao làm chữ trong ảnh nhỏ đến mức không đọc được.
          className="border-border w-full rounded-lg border"
          loading="lazy"
          onError={() => setImageFailed(true)}
        />
      )}
      {imagePath !== null && imageFailed && (
        <p
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive rounded-lg border p-4 text-sm"
        >
          Không tải được hình của câu này. Thử tải lại trang — bài làm vẫn được giữ. Nếu
          vẫn không hiện, báo giáo viên.
        </p>
      )}

      {passages.map((text, i) => (
        <div key={i} className="bg-muted/40 border-border rounded-lg border p-4">
          {passages.length > 1 && (
            <p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
              Đoạn {i + 1}/{passages.length}
            </p>
          )}
          {/*
            `whitespace-pre-wrap` giữ ngắt dòng của nguồn. Email, form, thông báo
            trong Part 7 dựa vào layout để hiểu — gộp thành một khối liền là làm
            câu hỏi khó hơn mức đề định.
          */}
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
        </div>
      ))}
    </div>
  )
}
