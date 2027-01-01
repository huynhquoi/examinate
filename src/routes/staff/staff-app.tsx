import { lazy, Suspense, useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ATTENDANCE_CHANGED } from '@/features/attendance/attendance-api'
import { useSession } from '@/features/auth/use-session'
import { RequireStaff } from '@/features/teacher/require-staff'
import { ROSTER_KEY } from '@/features/teacher/use-students'
import { AdminAssignments } from '../admin/assignments'
import { AdminEditExam } from '../admin/edit-exam'
import { AdminExams } from '../admin/exams'
import { AdminImportExam } from '../admin/import-exam'
import { AdminOverviewPage } from '../admin/overview'
import { AdminPracticeDashboard } from '../admin/practice-dashboard'
import { AdminScores } from '../admin/scores'
import { AdminToolsPdfCutter } from '../admin/tools-pdf-cutter'
import { AdminUsers } from '../admin/users'
import { AdminVocabBookDetail } from '../admin/vocab-book-detail'
import { AdminVocabBooks } from '../admin/vocab-books'
import { TeacherAssignmentDetail } from '../teacher/assignment-detail'
import { TeacherClassDetail } from '../teacher/class-detail'
import { TeacherClasses } from '../teacher/classes'
import { TeacherStudentDetail } from '../teacher/student-detail'
import { TeacherDictationAttemptPage } from '../teacher/teacher-dictation-attempt'
import { TeacherPracticeAttemptPage } from '../teacher/teacher-practice-attempt'
import { TuitionPage } from '../teacher/tuition'
import { AdminShell } from './admin-shell'

// Its chart is imported directly, so a printout never catches a chart that is still loading.
const TeacherStudentReport = lazy(() => import('../teacher/student-report'))

let cache: { userId: string | null; client: QueryClient } | null = null

// One cache per account: the next person on this tab must not see the previous one's data.
function clientFor(userId: string | null): QueryClient {
  if (cache === null || cache.userId !== userId) {
    cache = { userId, client: new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }) }
  }
  return cache.client
}

const classRoutes = (
  <>
    <Route index element={<TeacherClasses />} />
    <Route path=":classId" element={<TeacherClassDetail />} />
    <Route path=":classId/assignments/:assignmentId" element={<TeacherAssignmentDetail />} />
  </>
)

const studentRoutes = (
  <>
    <Route path=":studentId" element={<TeacherStudentDetail />} />
    <Route path=":studentId/practice/:attemptId" element={<TeacherPracticeAttemptPage />} />
    <Route path=":studentId/dictation/:attemptId" element={<TeacherDictationAttemptPage />} />
    <Route
      path=":studentId/reports/:reportId"
      element={
        <Suspense fallback={<p className="text-muted-foreground text-sm">Đang tải…</p>}>
          <TeacherStudentReport />
        </Suspense>
      }
    />
  </>
)

const adminRoutes = (
  <Route element={<AdminShell><Outlet /></AdminShell>}>
    <Route index element={<AdminOverviewPage />} />
    <Route path="exams" element={<AdminExams />} />
    <Route path="exams/new" element={<AdminImportExam />} />
    <Route path="exams/:examId/edit" element={<AdminEditExam />} />
    <Route path="practice" element={<AdminPracticeDashboard />} />
    <Route path="scores" element={<AdminScores />} />
    <Route path="tools/pdf-cutter" element={<AdminToolsPdfCutter />} />
    <Route path="users" element={<AdminUsers />} />
    <Route path="vocab-books" element={<AdminVocabBooks />} />
    <Route path="vocab-books/:bookId" element={<AdminVocabBookDetail />} />
    <Route path="classes">{classRoutes}</Route>
    <Route path="assignments" element={<AdminAssignments />} />
    <Route path="tuition" element={<TuitionPage />} />
    <Route path="students">
      <Route index element={<Navigate to="/admin/users?role=student" replace />} />
      {studentRoutes}
    </Route>
    <Route path="*" element={<Navigate to="/admin" replace />} />
  </Route>
)

const teacherClassRoutes = (
  <>
    <Route path="tuition" element={<TuitionPage />} />
    {classRoutes}
  </>
)

const AREAS = { admin: adminRoutes, classes: teacherClassRoutes, students: studentRoutes }

export default function StaffApp({ area }: { area: keyof typeof AREAS }) {
  const session = useSession()
  const userId = session.status === 'signed-in' ? session.userId : null

  // The popup sits outside this query client, so it can only announce its changes.
  useEffect(() => {
    const refresh = () => void clientFor(userId).invalidateQueries({ queryKey: ROSTER_KEY })
    window.addEventListener(ATTENDANCE_CHANGED, refresh)
    return () => window.removeEventListener(ATTENDANCE_CHANGED, refresh)
  }, [userId])

  return (
    <QueryClientProvider client={clientFor(userId)}>
      <RequireStaff adminOnly={area === 'admin'}>
        <Routes>
          {AREAS[area]}
          {area !== 'admin' && <Route path="*" element={<Navigate to="/classes" replace />} />}
        </Routes>
      </RequireStaff>
    </QueryClientProvider>
  )
}
