/**
 * Toàn bộ subtree `/teacher`. CLAUDE.md §7.
 *
 * ─── VÌ SAO `QueryClientProvider` Ở ĐÂY, KHÔNG Ở APP ROOT ───────────────────
 *
 * Một phiên luyện tập cam kết state-first: nguồn sự thật của đáp án là React state
 * thuần, không phải server cache. Đặt provider ở root thì route luyện tập NẰM TRONG
 * cây provider, và ai đó ở phiên sau "cải thiện" đường nộp bài thành `useMutation`
 * là hợp lệ về mặt kỹ thuật — không có gì chặn.
 *
 * Đặt ở đây thì route luyện tập về mặt CẤU TRÚC không chạm được. Rào bằng cấu trúc,
 * không bằng kỷ luật.
 *
 * ─── VÀ VÌ SAO FILE NÀY ĐƯỢC `React.lazy` ──────────────────────────────────
 *
 * `manualChunks` trong `vite.config.ts` MỘT MÌNH không đủ: `app.tsx` import tĩnh
 * mọi route, và Rollup resolve import tĩnh eager — chunk vẫn được tải ở initial load
 * của MỌI route, kể cả `/practice`. Đây là finding M15 của bản review phase 01–05.
 *
 * Một biên lazy duy nhất bọc cả subtree: TanStack Query + mọi màn hình GV chỉ tải
 * khi thật sự vào `/teacher/*`. Học sinh luyện tập tại nhà trên mạng yếu không tải hộ.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth } from '@/features/teacher/require-auth'
import { TeacherShell } from './teacher-shell'
import { TeacherLogin } from './login'
import { TeacherStudents } from './students'
import { TeacherStudentDetail } from './student-detail'
import { TeacherPracticeAttemptPage } from './teacher-practice-attempt'
import { TeacherDictationAttemptPage } from './teacher-dictation-attempt'
import { TeacherExams } from './exams'
import { TeacherImportExam } from './import-exam'
import { TeacherEditExam } from './edit-exam'
import { TeacherPracticeDashboard } from './practice-dashboard'
import { TeacherScores } from './scores'
import { TeacherToolsPdfCutter } from './tools-pdf-cutter'

/**
 * Một instance cho cả subtree, tạo ở module scope.
 *
 * Tạo trong component thì mỗi re-render là một cache mới → mọi query fetch lại. Đặt
 * ở module scope an toàn vì file này chỉ được nạp khi vào `/teacher/*`.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // GV mở lại tab liên tục trong lúc theo dõi lớp thi; 30s là đủ tươi mà không
      // biến mỗi lần focus thành một loạt request.
      staleTime: 30_000,
      retry: 1,
    },
  },
})

export default function TeacherApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        {/* Login là route DUY NHẤT trong subtree này không cần session. */}
        <Route path="login" element={<TeacherLogin />} />

        <Route
          element={
            <RequireAuth>
              <TeacherShell />
            </RequireAuth>
          }
        >
          <Route path="students" element={<TeacherStudents />} />
          <Route path="students/:studentId" element={<TeacherStudentDetail />} />
          <Route path="students/:studentId/practice/:attemptId" element={<TeacherPracticeAttemptPage />} />
          <Route path="students/:studentId/dictation/:attemptId" element={<TeacherDictationAttemptPage />} />
          <Route path="exams" element={<TeacherExams />} />
          <Route path="exams/new" element={<TeacherImportExam />} />
          <Route path="exams/:examId/edit" element={<TeacherEditExam />} />
          <Route path="practice" element={<TeacherPracticeDashboard />} />
          <Route path="scores" element={<TeacherScores />} />
          <Route path="tools/pdf-cutter" element={<TeacherToolsPdfCutter />} />
        </Route>

        {/* `/teacher` trần → vào danh sách đề. Không có trang tổng quan riêng (YAGNI). */}
        <Route path="*" element={<Navigate to="/teacher/exams" replace />} />
      </Routes>
    </QueryClientProvider>
  )
}
