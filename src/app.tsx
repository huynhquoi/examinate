import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { JoinExam } from './routes/join-exam'
import { TakeExam } from './routes/take-exam'

/**
 * Bộ khung route. Cưỡng chế CLAUDE.md NEVER #8: KHÔNG có route public.
 *
 * - `/`          → redirect sang login GV. Không landing page.
 * - `/j/:slug`   → link lớp: nhập họ tên để đổi lấy token. KHÔNG cần auth.
 * - `/t/:token`  → làm bài. KHÔNG cần auth.
 * - `/teacher/*` → yêu cầu auth GV. Lazy-load — xem ghi chú dưới.
 *
 * ─── HAI ROUTE KHÔNG AUTH — VÀ CHÚNG KHÔNG PHẢI ROUTE PUBLIC ────────────────
 *
 * Phiên sau sẽ đọc "route không auth" và tưởng đây là lỗ NEVER #8. Không phải: cả
 * hai gác bằng một UUID không đoán được (2^122) và không liệt kê được từ đâu cả —
 * `/j/:slug` bằng slug của link lớp, `/t/:token` bằng token attempt. Học sinh không
 * có tài khoản (§4), nên đó là loại credential duy nhất mô hình này có.
 *
 * Cái NEVER #8 cấm là trang ai cũng vào được mà không cần biết gì: landing page,
 * trang liệt kê đề. Không có route nào như vậy ở đây.
 *
 * ─── VÌ SAO `/teacher/*` PHẢI LÀ `React.lazy` ───────────────────────────────
 *
 * `QueryClientProvider` nằm trong `TeacherApp` (CLAUDE.md §7) để route thi về mặt
 * cấu trúc không chạm được TanStack Query. Nhưng `manualChunks` trong
 * `vite.config.ts` MỘT MÌNH không giữ được thư viện khỏi bundle trang thi: import
 * TĨNH được Rollup resolve eager, nên chunk vẫn tải ở initial load của MỌI route,
 * kể cả `/t/:token`.
 *
 * Đây là finding M15 của bản review phase 01–05. Học sinh thi tại nhà trên mạng yếu
 * không có lý do gì tải hộ code trang giáo viên.
 */
const TeacherApp = lazy(() => import('./routes/teacher/teacher-app'))

function ExamNotFound() {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-lg font-semibold">Không tìm thấy trang</p>
        {/* Không tiết lộ gì về cấu trúc route. */}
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

          {/*
            Import TĨNH, không `lazy` — cùng lý do như `TakeExam`: đây là màn hình
            ĐẦU TIÊN học sinh thấy, trên mạng nhà. Thêm một round-trip chunk vào đúng
            chỗ đó là thêm chờ cho mọi em.
          */}
          <Route path="/j/:slug" element={<JoinExam />} />

          {/* Reading (phase 05) + Listening (phase 07). */}
          <Route path="/t/:token" element={<TakeExam />} />

          <Route
            path="/teacher/*"
            element={
              <Suspense
                fallback={
                  <div className="flex min-h-svh items-center justify-center p-8">
                    <p className="text-muted-foreground text-sm">Đang tải…</p>
                  </div>
                }
              >
                <TeacherApp />
              </Suspense>
            }
          />

          <Route path="*" element={<ExamNotFound />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
