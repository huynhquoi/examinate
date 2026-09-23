/**
 * Lưới an toàn cuối của UI.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Một exception ném ra trong lúc render sẽ làm React unmount TOÀN BỘ cây. Không
 * có boundary thì học sinh đang luyện tập giữa chừng thấy **trang trắng hoàn toàn**
 * — không thông báo, không nút nào, không biết bài làm còn hay mất.
 *
 * Bắt buộc là class component — React 18 chưa có hook tương đương cho
 * `componentDidCatch`.
 *
 * Boundary KHÔNG bắt được: lỗi trong event handler, trong `setTimeout`, hay trong
 * code bất đồng bộ. Những đường đó cần try/catch riêng tại chỗ.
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
          <p className="text-xl font-bold">Trang gặp lỗi</p>

          {/*
            Đáp án luyện tập nằm trong React state THUẦN (CLAUDE.md §7), không phải
            localStorage — trang trắng nghĩa là lượt đang làm dở đã mất, không phải
            "vẫn được giữ". Nói đúng sự thật, không trấn an bằng thông tin sai.
          */}
          <p className="text-sm">
            <strong>Lượt luyện tập đang làm dở có thể đã mất.</strong> Bấm nút dưới để tải lại
            và bắt đầu lượt mới — làm lại không giới hạn số lần.
          </p>
          <p className="text-muted-foreground text-sm">
            Nếu vẫn lỗi sau khi tải lại, báo giáo viên.
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Tải lại trang
          </button>

          <p className="text-muted-foreground font-mono text-sm break-words">
            {this.state.error.message}
          </p>
        </div>
      </div>
    )
  }
}
