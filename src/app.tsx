import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { RequireIdentity } from './features/practice/require-identity'
import { ThemeClassSync } from './lib/theme/theme-class-sync'
import { DictationHub } from './routes/dictation'
import { DictationAttemptPage } from './routes/dictation-attempt'
import { DictationExamLayout } from './routes/dictation-exam'
import { DictationExamGroups } from './routes/dictation-exam-groups'
import { DictationGroupDoing } from './routes/dictation-group-doing'
import { DictationGroupResult } from './routes/dictation-group-result'
import { DictationHistoryPage } from './routes/dictation-history'
import { PracticeHistoryPage } from './routes/history'
import { PracticeHistoryDetailPage } from './routes/history-detail'
import { Practice } from './routes/practice'
import { PracticeExamPage } from './routes/practice-exam'
import { PracticeExamDo } from './routes/practice-exam-do'
import { PracticeExamIndex } from './routes/practice-exam-index'
import { PracticeExamResult } from './routes/practice-exam-result'
import { PracticeExamSetup } from './routes/practice-exam-setup'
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

/**
 * Cây route THẬT — element gốc của route splat `*` bên dưới (`router`). Tách khỏi
 * `App` để `createBrowserRouter` có JSX để trỏ vào ở module scope (phase-00 Key
 * Insight #1): `useBlocker` (dùng ở trang làm bài từ phase 01/02) CHỈ chạy được
 * trong data router, không chạy được với `<BrowserRouter>` thường.
 */
function AppRoot() {
  return (
    <>
      {/*
        Nằm TRONG cây route (`RouterProvider`), NGOÀI `<Routes>`. Áp lại
        `.dark`/`color-scheme` mỗi khi route hoặc theme preference đổi (điều hướng
        SPA); lần tải đầu đã được `public/theme-init.js` lo trước React mount, tránh
        nháy màu. Render null, không có UI.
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
              `/practice/:examId` = LAYOUT (`PracticeExamPage`, phase 01 reshape) tải
              đề MỘT LẦN qua `practice-exam?action=detail`, giao cho 4 route con qua
              Outlet context — mỗi bước một URL riêng, thay hẳn máy trạng thái
              `detail → picking → doing → review` cũ:
                index    → chọn part/full test
                `setup`  → xác nhận part + chọn giờ tự nộp (chưa gọi `practice-start`)
                `do`     → TRANG LÀM BÀI — guard rời trang (`useLeaveAttemptGuard`),
                           KHÔNG breadcrumb (`student-breadcrumbs.ts`: `crumbs: []`);
                           F5 gọi lại `practice-start`, đồng hồ tính theo SERVER
                           (`started_at`), không reset về đầu
                `result` → xem lại NGAY sau khi nộp, đọc `location.state.result` —
                           F5/Back/Forward hiện lại (state nằm trong
                           `history.state`), bookmark/tab mới thì về trang đề

              `/practice` bookmark thẳng vẫn chạy đúng — layout route bọc MỌI path
              khớp bên dưới nó bất kể người dùng vào từ URL nào (cùng cách
              `/teacher/students` hoạt động dưới `RequireAuth`).
            */}
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/:examId" element={<PracticeExamPage />}>
              <Route index element={<PracticeExamIndex />} />
              <Route path="setup" element={<PracticeExamSetup />} />
              <Route path="do" element={<PracticeExamDo />} />
              <Route path="result" element={<PracticeExamResult />} />
            </Route>

            {/*
              `/dictation/:examId` = LAYOUT (`DictationExamLayout`, phase 02) tải đề +
              danh sách đoạn Nghe MỘT LẦN, giao cho 3 route con qua Outlet context —
              đổi đoạn chỉ đổi route con, không tải lại đề:
                index             → chọn đoạn Listening (Part 1-4)
                `:groupId`        → TRANG LÀM BÀI của một đoạn — guard rời trang,
                                    KHÔNG breadcrumb (`student-breadcrumbs.ts`:
                                    `crumbs: []`)
                `:groupId/result` → xem lại NGAY sau khi nộp, đọc `location.state`

              `/dictation/history` + `/dictation/history/:attemptId` PHẢI đứng TRƯỚC
              `/dictation/:examId` — khớp segment tĩnh trước động, đúng nguyên tắc
              `resolveBreadcrumbs`/`student-breadcrumbs.ts` (thứ tự đó dùng `.find()`
              tuần tự nên bắt buộc; `<Routes>` của react-router tự xếp hạng nên không
              bắt buộc, nhưng giữ CÙNG thứ tự cho khỏi rối).
            */}
            <Route path="/dictation" element={<DictationHub />} />
            <Route path="/dictation/history" element={<DictationHistoryPage />} />
            <Route path="/dictation/history/:attemptId" element={<DictationAttemptPage />} />
            <Route path="/dictation/:examId" element={<DictationExamLayout />}>
              <Route index element={<DictationExamGroups />} />
              <Route path=":groupId" element={<DictationGroupDoing />} />
              <Route path=":groupId/result" element={<DictationGroupResult />} />
            </Route>

            {/*
              `/history` (mọi đề) + `/history/:attemptId` (chi tiết một lượt). Lịch sử
              là dữ liệu ĐÃ NỘP, đọc lại được bất cứ lúc nào — bookmark được, back/
              forward đúng nghĩa, KHÔNG có `useLeaveAttemptGuard` (khác `do`/`:groupId`
              ở trên — hai route đó mới là "trang làm bài" cần chặn rời trang).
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
    </>
  )
}

/**
 * Bán kính data router nhỏ nhất để có `useBlocker` (phase-00 Key Insight #1): một
 * route splat `*` DUY NHẤT trỏ vào `AppRoot`, cây `<Routes>` con cháu bên trong giữ
 * NGUYÊN — kể cả `/teacher/*` lazy có `<Routes>` riêng của nó. Tạo ở MODULE SCOPE
 * (không phải trong `App`) để không bị tạo lại mỗi lần render.
 */
const router = createBrowserRouter([{ path: '*', element: <AppRoot /> }])

export function App() {
  return <RouterProvider router={router} />
}
