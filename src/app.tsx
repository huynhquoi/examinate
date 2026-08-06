import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { JoinExam } from './routes/join-exam'
import { Practice } from './routes/practice'
import { TakeExam } from './routes/take-exam'

/**
 * Bộ khung route. Cưỡng chế CLAUDE.md NEVER #8: KHÔNG có route public.
 *
 * - `/`          → redirect. Dev (`import.meta.env.DEV` — `npm run dev`/`dev:remote`)
 *                  sang login GV cho tiện code; bản build production (Vercel)
 *                  sang `/practice` vì đó là cửa học sinh dùng, GV tự gõ
 *                  `/teacher/login` khi cần. Không landing page ở cả hai trường hợp
 *                  — vẫn là redirect, không phải trang liệt kê gì.
 * - `/j/:slug`   → link lớp: nhập họ tên để đổi lấy token. KHÔNG cần auth.
 * - `/t/:token`  → làm bài. KHÔNG cần auth.
 * - `/practice`  → hub luyện tập: nhập họ tên để đổi lấy token định danh. KHÔNG cần auth.
 * - `/teacher/*` → yêu cầu auth GV. Lazy-load — xem ghi chú dưới.
 *
 * ─── BA ROUTE KHÔNG AUTH — VÀ CHÚNG KHÔNG PHẢI ROUTE PUBLIC (TRỪ MỘT NGOẠI LỆ) ──
 *
 * Phiên sau sẽ đọc "route không auth" và tưởng đây là lỗ NEVER #8. `/j/:slug` và
 * `/t/:token` không phải: cả hai gác bằng một UUID không đoán được (2^122) và không
 * liệt kê được từ đâu cả — `/j/:slug` bằng slug của link lớp, `/t/:token` bằng token
 * attempt. Học sinh không có tài khoản (§4), nên đó là loại credential duy nhất mô
 * hình này có cho hai route đó.
 *
 * `/practice` KHÁC: nó KHÔNG có UUID gác — ai gõ đúng URL cũng mở được. Cái nó cho
 * người lạ khi vừa mở chỉ là một ô nhập tên; credential ở đây là HỌ TÊN TRONG ROSTER
 * (nhập lại đúng tên là nhận lại token định danh), không phải URL. NEVER #8 vẫn
 * không bị phá — cái nó cấm là trang ai cũng vào được mà KHÔNG CẦN BIẾT GÌ (landing
 * page, trang liệt kê đề), và `/practice` không liệt kê hay gợi ý tên nào. Nhưng
 * hàng rào ở đây mỏng hơn hai route kia một lớp, và điều đó ghi tại đây thay vì để
 * phiên sau tự phát hiện rồi hoảng — xem phase-03.md (Key Insights) và CLAUDE.md §2.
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
          <Route
            path="/"
            element={<Navigate to={import.meta.env.DEV ? '/teacher/login' : '/practice'} replace />}
          />

          {/*
            Import TĨNH, không `lazy` — cùng lý do như `TakeExam`: đây là màn hình
            ĐẦU TIÊN học sinh thấy, trên mạng nhà. Thêm một round-trip chunk vào đúng
            chỗ đó là thêm chờ cho mọi em.
          */}
          <Route path="/j/:slug" element={<JoinExam />} />

          {/* Reading (phase 05) + Listening (phase 07). */}
          <Route path="/t/:token" element={<TakeExam />} />

          {/*
            Import TĨNH, cùng lý do `JoinExam`/`TakeExam`: màn hình đầu tiên học sinh
            thấy khi luyện tập, trên mạng nhà.

            `/practice/:examId` CHỈ để URL phản ánh "đang xem đề nào" (bookmark được,
            back/forward trình duyệt đúng nghĩa) — KHÔNG phải resume một lượt đang
            làm. Cả hai path render CÙNG `<Practice>`; component tự đọc `useParams()`
            để biết vào thẳng màn chọn part của đề nào sau khi hub tải xong. Màn
            `doing`/`review` vẫn KHÔNG có URL riêng — F5 giữa lúc làm bài vẫn mất bài
            dở (chấp nhận được, xem `use-practice-flow.ts`), chỉ khác là quay lại
            đúng đề đang xem thay vì luôn về lưới.
          */}
          <Route path="/practice" element={<Practice />} />
          <Route path="/practice/:examId" element={<Practice />} />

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
