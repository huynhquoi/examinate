import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { RequireIdentity } from './features/practice/require-identity'
import { ThemeClassSync } from './lib/theme/theme-class-sync'
import { Dictation } from './routes/dictation'
import { PracticeHistoryPage } from './routes/history'
import { PracticeHistoryDetailPage } from './routes/history-detail'
import { JoinExam } from './routes/join-exam'
import { Practice } from './routes/practice'
import { PracticeShell } from './routes/practice-shell'
import { TakeExam } from './routes/take-exam'

/**
 * Bộ khung route. Cưỡng chế CLAUDE.md NEVER #8: KHÔNG có route public.
 *
 * - `/`          → trang chủ học sinh THẬT (không còn redirect). Gate định danh
 *                  (`RequireIdentity`) → sidebar (`PracticeShell`) → `<Outlet/>`.
 *                  Chưa định danh → form nhập tên toàn màn hình, không sidebar.
 * - `/j/:slug`   → link lớp: nhập họ tên để đổi lấy token. KHÔNG cần auth.
 * - `/t/:token`  → làm bài. KHÔNG cần auth.
 * - `/practice`  → hub luyện tập, giờ nằm TRONG layout route ở `/`. KHÔNG cần auth.
 * - `/history`   → lịch sử luyện tập (phase 04), CÙNG layout route. KHÔNG cần auth.
 * - `/teacher/*` → yêu cầu auth GV. Lazy-load — xem ghi chú dưới.
 *
 * ─── BỐN ROUTE KHÔNG AUTH — VÀ CHÚNG KHÔNG PHẢI ROUTE PUBLIC (TRỪ MỘT NGOẠI LỆ) ──
 *
 * Phiên sau sẽ đọc "route không auth" và tưởng đây là lỗ NEVER #8. `/j/:slug` và
 * `/t/:token` không phải: cả hai gác bằng một UUID không đoán được (2^122) và không
 * liệt kê được từ đâu cả — `/j/:slug` bằng slug của link lớp, `/t/:token` bằng token
 * attempt. Học sinh không có tài khoản (§4), nên đó là loại credential duy nhất mô
 * hình này có cho hai route đó.
 *
 * `/` (và `/practice`, `/dictation` ở phase 03, `/history` ở phase 04) KHÁC: KHÔNG
 * có UUID gác — ai gõ đúng URL cũng mở được. Cái nó cho người lạ khi vừa mở chỉ là
 * một ô nhập tên; credential ở đây là HỌ TÊN TRONG ROSTER (nhập lại đúng tên là
 * nhận lại token định danh), không phải URL. NEVER #8 vẫn không bị phá — cái nó cấm
 * là trang ai cũng vào được mà KHÔNG CẦN BIẾT GÌ (landing page, trang liệt kê đề),
 * và nhóm route này không liệt kê hay gợi ý tên nào. Nhưng hàng rào ở đây mỏng hơn
 * hai route kia một lớp, và điều đó ghi tại đây thay vì để phiên sau tự phát hiện
 * rồi hoảng — xem phase-01.md (Key Insights) và CLAUDE.md §2.
 *
 * ─── VÌ SAO BỎ NHÁNH `import.meta.env.DEV` Ở `/` ────────────────────────────
 *
 * `/` trước đây chỉ là redirect nên một nhánh DEV ở đó vô hại — không ai "ở lại"
 * trang redirect để thấy khác biệt. Giờ `/` là trang thật (identity gate + sidebar
 * + hub), nên giữ nhánh DEV nghĩa là dev và bản build hiện HAI THỨ KHÁC NHAU tại
 * đúng route dùng nhiều nhất — che lỗi thay vì tiết kiệm thao tác. `/teacher/login`
 * vẫn gõ thẳng URL vào được ở cả hai môi trường, đó là toàn bộ thứ tiện lợi cũ đó
 * đem lại — không mất gì khi bỏ nhánh này.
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
        Phase 02 (dark/light mode). Cần `useLocation` (react-router) nên phải nằm
        TRONG `BrowserRouter`, nhưng đứng NGOÀI `<Routes>` — không chạm khối
        `/t/:token` bên dưới. Áp lại `.dark`/`color-scheme` mỗi khi route hoặc theme
        preference đổi (điều hướng SPA, vd `/j/:slug` → `/t/:token`); lần tải đầu đã
        được `public/theme-init.js` lo trước React mount, tránh nháy màu. Render null,
        không có UI.
      */}
      <ThemeClassSync />
      {/*
        Boundary bọc TOÀN BỘ route, không phải chỉ route thi. Một exception lúc
        render mà không có nó là trang trắng — với học sinh đang thi giữa chừng thì
        đó là mất bài theo cảm nhận, dù localStorage vẫn còn nguyên.
      */}
      <ErrorBoundary>
        <Routes>
          {/*
            Import TĨNH, không `lazy` — cùng lý do như `TakeExam`: đây là màn hình
            ĐẦU TIÊN học sinh thấy, trên mạng nhà. Thêm một round-trip chunk vào đúng
            chỗ đó là thêm chờ cho mọi em.
          */}
          <Route path="/j/:slug" element={<JoinExam />} />

          {/*
            Reading (phase 05) + Listening (phase 07). Bọc trong `.theme-exam-neutral`
            (phase 01, index.css) — scope CSS khai lại NGUYÊN VĂN bộ token xám cũ, giữ
            màn thi thật không đổi dù `:root` đã sang pastel. `display: contents` nên
            KHÔNG sinh box mới, không ảnh hưởng layout của `TakeExam`.
          */}
          <Route
            path="/t/:token"
            element={
              <div className="theme-exam-neutral">
                <TakeExam />
              </div>
            }
          />

          {/*
            Layout route: gate định danh → sidebar → `<Outlet/>`. Import TĨNH, cùng
            lý do `JoinExam`/`TakeExam`: màn hình đầu tiên học sinh thấy, trên mạng
            nhà — cả lúc CHƯA định danh (form) lẫn lúc đã định danh (hub).

            Chỉ subtree luyện tập của học sinh nằm trong gate. `/j/:slug`, `/t/:token`,
            `/teacher/*`, `*` giữ NGUYÊN NGOÀI layout route này — em đang thi thật
            không có (và không cần) token định danh luyện tập; kéo `/t/:token` vào
            trong gate là hỏi tên một em đang giữa bài thi. Đây là lỗi tệ nhất phase
            này tạo ra được (xem phase-01.md, Key Insights + Risk Assessment).
          */}
          <Route element={<RequireIdentity><PracticeShell /></RequireIdentity>}>
            <Route path="/" element={<Navigate to="/practice" replace />} />

            {/*
              `/practice/:examId` CHỈ để URL phản ánh "đang xem đề nào" (bookmark
              được, back/forward trình duyệt đúng nghĩa) — KHÔNG phải resume một
              lượt đang làm. Cả hai path render CÙNG `<Practice>`; component tự đọc
              `useParams()` để biết vào thẳng màn chọn part của đề nào sau khi hub
              tải xong. Màn `doing`/`review` vẫn KHÔNG có URL riêng — F5 giữa lúc
              làm bài vẫn mất bài dở (chấp nhận được, xem `use-practice-flow.ts`),
              chỉ khác là quay lại đúng đề đang xem thay vì luôn về lưới.

              `/practice` bookmark thẳng vẫn chạy đúng — layout route bọc MỌI path
              khớp bên dưới nó bất kể người dùng vào từ URL nào (cùng cách
              `/teacher/students` hoạt động dưới `RequireAuth`).
            */}
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/:examId" element={<Practice />} />

            {/*
              `/dictation/:examId` cùng ngữ nghĩa `/practice/:examId` ở trên — CHỈ
              đánh dấu đang xem đề nào, KHÔNG phải resume (xem `dictation.tsx`).
            */}
            <Route path="/dictation" element={<Dictation />} />
            <Route path="/dictation/:examId" element={<Dictation />} />

            {/*
              Phase 04: `/history` (mọi đề) + `/history/:attemptId` (chi tiết một
              lượt). Route THẬT (khác `doing`/`review` của `/practice` ở trên) —
              lịch sử là dữ liệu ĐÃ NỘP, đọc lại được bất cứ lúc nào nên bookmark
              được, back/forward đúng nghĩa. Xem phase-04.md, Key Insights.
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
