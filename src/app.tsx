import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { RequireIdentity } from './features/practice/require-identity'
import { ThemeClassSync } from './lib/theme/theme-class-sync'
import { Dictation } from './routes/dictation'
import { DictationAttemptPage } from './routes/dictation-attempt'
import { DictationHistoryPage } from './routes/dictation-history'
import { PracticeHistoryPage } from './routes/history'
import { PracticeHistoryDetailPage } from './routes/history-detail'
import { Practice } from './routes/practice'
import { PracticeExamPage } from './routes/practice-exam'
import { PracticeShell } from './routes/practice-shell'

/**
 * Bộ khung route. Cưỡng chế CLAUDE.md NEVER #8: KHÔNG có route public.
 *
 * - `/`          → trang chủ học sinh. Gate định danh (`RequireIdentity`) → sidebar
 *                  (`PracticeShell`) → `<Outlet/>`. Chưa định danh → form nhập tên
 *                  toàn màn hình, không sidebar.
 * - `/practice`  → hub luyện tập, nằm TRONG layout route ở `/`. KHÔNG cần auth.
 * - `/dictation` → luyện nghe điền từ, CÙNG layout route. KHÔNG cần auth.
 * - `/history`   → lịch sử luyện tập, CÙNG layout route. KHÔNG cần auth.
 * - `/teacher/*` → yêu cầu auth GV. Lazy-load — xem ghi chú dưới.
 *
 * ─── BỐN ROUTE KHÔNG AUTH NÀY KHÔNG PHẢI ROUTE PUBLIC ───────────────────────
 *
 * Phiên sau sẽ đọc "route không auth" và tưởng đây là lỗ NEVER #8. KHÔNG có UUID nào
 * gác cả — ai gõ đúng URL cũng mở được. Cái nó cho người lạ khi vừa mở chỉ là một ô
 * nhập tên; credential ở đây là HỌ TÊN TRONG ROSTER (nhập lại đúng tên là nhận lại
 * token định danh), không phải URL. NEVER #8 vẫn không bị phá — cái nó cấm là trang ai
 * cũng vào được mà KHÔNG CẦN BIẾT GÌ (landing page, trang liệt kê đề), và nhóm route
 * này không liệt kê hay gợi ý tên nào. Xem CLAUDE.md §2.
 *
 * ─── VÌ SAO `/teacher/*` PHẢI LÀ `React.lazy` ───────────────────────────────
 *
 * `QueryClientProvider` nằm trong `TeacherApp` (CLAUDE.md §7) để trang luyện tập về
 * mặt cấu trúc không chạm được TanStack Query — nguồn sự thật của một phiên luyện tập
 * là React state thuần, không phải server cache. Nhưng `manualChunks` trong
 * `vite.config.ts` MỘT MÌNH không giữ được thư viện khỏi bundle: import TĨNH được
 * Rollup resolve eager, nên chunk vẫn tải ở initial load của MỌI route nếu import
 * thẳng. Một biên lazy duy nhất bọc cả subtree `/teacher` giữ TanStack Query + mọi
 * màn hình GV chỉ tải khi thật sự vào đó.
 */
const TeacherApp = lazy(() => import('./routes/teacher/teacher-app'))

function ExamNotFound() {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-xl font-bold">Không tìm thấy trang</p>
        {/* Không tiết lộ gì về cấu trúc route. */}
      </div>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      {/*
        Cần `useLocation` (react-router) nên phải nằm TRONG `BrowserRouter`, đứng
        NGOÀI `<Routes>`. Áp lại `.dark`/`color-scheme` mỗi khi route hoặc theme
        preference đổi (điều hướng SPA); lần tải đầu đã được `public/theme-init.js` lo
        trước React mount, tránh nháy màu. Render null, không có UI.
      */}
      <ThemeClassSync />
      {/*
        Boundary bọc TOÀN BỘ route. Một exception lúc render mà không có nó là trang
        trắng — với học sinh đang luyện tập giữa chừng thì đó là mất bài theo cảm
        nhận.
      */}
      <ErrorBoundary>
        <Routes>
          {/*
            Layout route: gate định danh → sidebar → `<Outlet/>`. Import TĨNH: màn
            hình đầu tiên học sinh thấy, trên mạng nhà — cả lúc CHƯA định danh (form)
            lẫn lúc đã định danh (hub).
          */}
          <Route element={<RequireIdentity><PracticeShell /></RequireIdentity>}>
            <Route path="/" element={<Navigate to="/practice" replace />} />

            {/*
              `/practice` = hub (tag + tìm + phân trang, URL giữ `?tag=&q=&page=`).
              `/practice/:examId` (phase 02, MỚI) = trang MỘT đề, route RIÊNG —
              `PracticeExamPage` tự tải theo `examId` qua `practice-exam?action=detail`,
              KHÔNG còn dò trong danh sách hub (hub giờ chỉ giữ trang hiện tại, phase
              02 Key Insight #2). Màn `doing`/`review` vẫn KHÔNG có URL riêng — F5
              giữa lúc làm bài vẫn mất bài dở (chấp nhận được, xem `use-practice-flow.ts`).

              `/practice` bookmark thẳng vẫn chạy đúng — layout route bọc MỌI path
              khớp bên dưới nó bất kể người dùng vào từ URL nào (cùng cách
              `/teacher/students` hoạt động dưới `RequireAuth`).
            */}
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/:examId" element={<PracticeExamPage />} />

            {/*
              `/dictation/:examId` cùng ngữ nghĩa `/practice/:examId` ở trên — CHỈ
              đánh dấu đang xem đề nào, KHÔNG phải resume (xem `dictation.tsx`).

              `/dictation/history` + `/dictation/history/:attemptId` (phase 04) PHẢI
              đứng TRƯỚC `/dictation/:examId` — khớp segment tĩnh trước động, đúng
              nguyên tắc `resolveBreadcrumbs`/`student-breadcrumbs.ts` (thứ tự đó
              dùng `.find()` tuần tự nên bắt buộc; `<Routes>` của react-router tự
              xếp hạng nên không bắt buộc, nhưng giữ CÙNG thứ tự cho khỏi rối).
            */}
            <Route path="/dictation" element={<Dictation />} />
            <Route path="/dictation/history" element={<DictationHistoryPage />} />
            <Route path="/dictation/history/:attemptId" element={<DictationAttemptPage />} />
            <Route path="/dictation/:examId" element={<Dictation />} />

            {/*
              `/history` (mọi đề) + `/history/:attemptId` (chi tiết một lượt). Route
              THẬT (khác `doing`/`review` của `/practice` ở trên) — lịch sử là dữ
              liệu ĐÃ NỘP, đọc lại được bất cứ lúc nào nên bookmark được, back/forward
              đúng nghĩa.
            */}
            <Route path="/history" element={<PracticeHistoryPage />} />
            <Route path="/history/:attemptId" element={<PracticeHistoryDetailPage />} />
          </Route>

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
