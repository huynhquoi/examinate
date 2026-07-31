import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { TakeExam } from './routes/take-exam'

/**
 * Bộ khung route. Mỗi route dưới đây sẽ được thay bằng màn hình thật ở các
 * phase sau — cấu trúc dựng sẵn ở đây để cưỡng chế CLAUDE.md NEVER #8 ngay từ
 * đầu: KHÔNG có route public.
 *
 * - `/`              → redirect sang login GV. Không landing page.
 * - `/t/:token`      → route DUY NHẤT không cần auth. Cổng vào của học sinh.
 * - `/teacher/*`     → yêu cầu auth GV. QueryClientProvider sẽ bọc riêng
 *                      subtree này ở phase 08, KHÔNG bọc ở app root
 *                      (CLAUDE.md §7 — rào cấu trúc cho localStorage-first).
 */
function Placeholder({ label, phase }: { label: string; phase: string }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-lg font-semibold">{label}</p>
        <p className="text-muted-foreground text-sm">Sẽ triển khai ở {phase}</p>
      </div>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      {/*
        Boundary bọc TOÀN BỘ route, không phải chỉ route thi. Một exception lúc
        render mà không có nó là trang trắng — với học sinh đang thi giữa chừng thì
        đó là mất bài theo cảm nhận, dù localStorage vẫn còn nguyên.
      */}
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Navigate to="/teacher/login" replace />} />

          {/* Reading xong ở phase 05. Nhánh Listening của màn hình này là phase 07. */}
          <Route path="/t/:token" element={<TakeExam />} />

          <Route
            path="/teacher/login"
            element={<Placeholder label="Đăng nhập giáo viên" phase="phase 08" />}
          />
          <Route
            path="/teacher/students"
            element={<Placeholder label="Quản lý học sinh" phase="phase 08" />}
          />
          <Route
            path="/teacher/exams"
            element={<Placeholder label="Danh sách đề" phase="phase 08" />}
          />
          <Route
            path="/teacher/exams/:examId/attempts"
            element={<Placeholder label="Sinh token & theo dõi" phase="phase 08" />}
          />
          <Route
            path="/teacher/results"
            element={<Placeholder label="Bảng điểm" phase="phase 09" />}
          />

          {/* Không tiết lộ gì về cấu trúc route. */}
          <Route path="*" element={<Placeholder label="Không tìm thấy trang" phase="—" />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
