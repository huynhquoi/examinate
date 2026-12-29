import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/error-boundary'
import { RequireSession } from './features/auth/require-session'
import { ThemeClassSync } from './lib/theme/theme-class-sync'
import { DictationHub } from './routes/dictation'
import { DictationAttemptPage } from './routes/dictation-attempt'
import { DictationExamLayout } from './routes/dictation-exam'
import { DictationExamGroups } from './routes/dictation-exam-groups'
import { DictationGroupDoing } from './routes/dictation-group-doing'
import { DictationGroupResult } from './routes/dictation-group-result'
import { DictationHistoryPage } from './routes/dictation-history'
import { DictationPartsPage } from './routes/dictation-parts'
import { DictationSectionLayout } from './routes/dictation-section-layout'
import { PracticeHistoryPage } from './routes/history'
import { PracticeHistoryDetailPage } from './routes/history-detail'
import { Practice } from './routes/practice'
import { PracticeExamPage } from './routes/practice-exam'
import { PracticeExamDo } from './routes/practice-exam-do'
import { PracticeExamIndex } from './routes/practice-exam-index'
import { StudentHome } from './routes/student-home'
import { PracticeExamResult } from './routes/practice-exam-result'
import { PracticeExamSetup } from './routes/practice-exam-setup'
import { PracticeExamStudy } from './routes/practice-exam-study'
import { PracticeExamWrong } from './routes/practice-exam-wrong'
import { PracticeShell, VocabCaptureLayout } from './routes/practice-shell'
import { VocabPage } from './routes/vocab'
import { VocabBookDetailPage } from './routes/vocab-book-detail'
import { VocabBookLearnPage } from './routes/vocab-book-learn'
import { VocabBooksPage } from './routes/vocab-books'
import { VocabFlashcardPage } from './routes/vocab-flashcard'
import { VocabLayout } from './routes/vocab-layout'
import { VocabReviewPage } from './routes/vocab-review'
import { VocabStatsPage } from './routes/vocab-stats'

// Lazy boundary keeps TanStack Query and all staff screens out of the student bundle.
const StaffApp = lazy(() => import('./routes/staff/staff-app'))

function StaffArea({ area }: { area: 'admin' | 'classes' | 'students' }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] w-full items-center justify-center p-8">
          <p className="text-muted-foreground text-sm">Đang tải…</p>
        </div>
      }
    >
      <StaffApp area={area} />
    </Suspense>
  )
}

// Old bookmarks: only the admin ever used /teacher.
function MovedToAdmin() {
  const { pathname } = useLocation()
  return <Navigate to={pathname.replace('/teacher', '/admin')} replace />
}

function ExamNotFound() {
  return (
    <div className="flex min-h-svh items-center justify-center p-8">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-xl font-bold">Không tìm thấy trang</p>
      </div>
    </div>
  )
}

function AppRoot() {
  return (
    <>
      <ThemeClassSync />
      <ErrorBoundary>
        <Routes>
          <Route element={<RequireSession><PracticeShell /></RequireSession>}>
            <Route element={<VocabCaptureLayout />}>
              <Route path="/" element={<StudentHome />} />

              <Route path="/practice" element={<Practice />} />
              <Route path="/practice/:examId" element={<PracticeExamPage />}>
                <Route index element={<PracticeExamIndex />} />
                <Route path="setup" element={<PracticeExamSetup />} />
                <Route path="do" element={<PracticeExamDo />} />
                <Route path="result" element={<PracticeExamResult />} />
                <Route path="study" element={<PracticeExamStudy />} />
                <Route path="wrong" element={<PracticeExamWrong />} />
              </Route>

              <Route element={<DictationSectionLayout />}>
                <Route path="/dictation" element={<DictationHub />} />
                <Route path="/dictation/parts" element={<DictationPartsPage />} />
                <Route path="/dictation/history" element={<DictationHistoryPage />} />
              </Route>
              <Route path="/dictation/history/:attemptId" element={<DictationAttemptPage />} />
              <Route path="/dictation/:examId" element={<DictationExamLayout />}>
                <Route index element={<DictationExamGroups />} />
                <Route path=":groupId" element={<DictationGroupDoing />} />
                <Route path=":groupId/result" element={<DictationGroupResult />} />
              </Route>

              <Route path="/history" element={<PracticeHistoryPage />} />
              <Route path="/history/:attemptId" element={<PracticeHistoryDetailPage />} />

              <Route path="/vocab" element={<VocabLayout />}>
                <Route index element={<VocabPage />} />
                <Route path="flashcard" element={<VocabFlashcardPage />} />
                <Route path="stats" element={<VocabStatsPage />} />
                <Route path="review" element={<VocabReviewPage />} />
                <Route path="books" element={<VocabBooksPage />} />
                <Route path="books/:bookId" element={<VocabBookDetailPage />} />
                <Route path="books/:bookId/learn" element={<VocabBookLearnPage />} />
              </Route>
            </Route>

            <Route path="/classes/*" element={<StaffArea area="classes" />} />
            <Route path="/students/*" element={<StaffArea area="students" />} />
          </Route>

          <Route path="/admin/*" element={<StaffArea area="admin" />} />
          <Route path="/teacher/*" element={<MovedToAdmin />} />

          <Route path="*" element={<ExamNotFound />} />
        </Routes>
      </ErrorBoundary>
    </>
  )
}

// Data router exists only to enable useBlocker; the single splat route keeps <Routes> intact.
const router = createBrowserRouter([{ path: '*', element: <AppRoot /> }])

export function App() {
  return <RouterProvider router={router} />
}
