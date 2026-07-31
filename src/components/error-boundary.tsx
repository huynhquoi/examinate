/**
 * Lưới an toàn cuối của UI.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Một exception ném ra trong lúc render sẽ làm React unmount TOÀN BỘ cây. Không
 * có boundary thì học sinh đang thi giữa chừng thấy **trang trắng hoàn toàn** —
 * không thông báo, không nút nào, không biết bài làm còn hay mất.
 *
 * Thực tế bài làm VẪN AN TOÀN: đáp án nằm trong localStorage và đã được đẩy lên
 * server ở snapshot gần nhất (CLAUDE.md §7). Nhưng học sinh không có cách nào
 * biết điều đó từ một trang trắng — và đó mới là thiệt hại thật: em ấy hoảng, tắt
 * máy, hoặc gọi giáo viên giữa giờ thi.
 *
 * Nên thông điệp ở đây phải nói ĐÚNG MỘT ĐIỀU trước tiên: bài làm còn nguyên.
 *
 * Bắt buộc là class component — React 18 chưa có hook tương đương cho
 * `componentDidCatch`.
 *
 * Boundary KHÔNG bắt được: lỗi trong event handler, trong `setTimeout`, hay trong
 * code bất đồng bộ. Những đường đó đã có try/catch riêng ở `exam-api.ts` và
 * `use-answer-sync.ts`.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { error: Error | null }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Không có dịch vụ log từ xa (app nội bộ, lớp đóng). Console là nơi giáo viên
    // xem được khi ngồi cạnh máy học sinh.
    console.error('Lỗi render:', error, info.componentStack)
  }

  render() {
    if (this.state.error === null) return this.props.children

    return (
      <div className="flex min-h-svh items-center justify-center p-8">
        <div className="max-w-md space-y-4 text-center">
          <p className="text-lg font-semibold">Trang gặp lỗi</p>

          {/* Câu quan trọng nhất, đặt trước mọi thứ khác. */}
          <p className="text-sm">
            <strong>Bài làm của bạn vẫn được giữ.</strong> Đáp án đã chọn nằm trong bộ nhớ
            trình duyệt và đã được gửi lên máy chủ ở lần lưu gần nhất.
          </p>
          <p className="text-muted-foreground text-sm">
            Bấm nút dưới để tải lại. Nếu vẫn lỗi, báo giáo viên — đừng đóng máy.
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Tải lại trang
          </button>

          <p className="text-muted-foreground font-mono text-xs break-words">
            {this.state.error.message}
          </p>
        </div>
      </div>
    )
  }
}
