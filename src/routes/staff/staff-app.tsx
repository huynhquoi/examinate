import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom'
import { useSession } from '@/features/auth/use-session'
import { RequireAdmin, RequireStaff } from '@/features/teacher/require-role'
import { AdminEditExam } from '../admin/edit-exam'
import { AdminExams } from '../admin/exams'
import { AdminImportExam } from '../admin/import-exam'
import { AdminPracticeDashboard } from '../admin/practice-dashboard'
import { AdminScores } from '../admin/scores'
import { AdminStudents } from '../admin/students'
import { AdminToolsPdfCutter } from '../admin/tools-pdf-cutter'
import { AdminUsers } from '../admin/users'
import { TeacherClassDetail } from '../teacher/class-detail'
import { TeacherClasses } from '../teacher/classes'
import { TeacherLogin } from '../teacher/login'
import { TeacherStudentDetail } from '../teacher/student-detail'
import { TeacherDictationAttemptPage } from '../teacher/teacher-dictation-attempt'
import { TeacherPracticeAttemptPage } from '../teacher/teacher-practice-attempt'
import { StaffShell } from './staff-shell'

let cache: { userId: string | null; client: QueryClient } | null = null

// One cache per account, shared by /teacher and /admin: the next person on this tab must not see the previous one's data.
function clientFor(userId: string | null): QueryClient {
  if (cache === null || cache.userId !== userId) {
    cache = { userId, client: new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }) }
  }
  return cache.client
}

function MovedExamEdit() {
  const { examId } = useParams()
  return <Navigate to={`/admin/exams/${examId}/edit`} replace />
}

const MOVED_TO_ADMIN = ['exams', 'exams/new', 'practice', 'scores', 'tools/pdf-cutter', 'students']

const teacherRoutes = (
  <>
    <Route path="classes" element={<TeacherClasses />} />
    <Route path="classes/:classId" element={<TeacherClassDetail />} />
    <Route path="students/:studentId" element={<TeacherStudentDetail />} />
    <Route path="students/:studentId/practice/:attemptId" element={<TeacherPracticeAttemptPage />} />
    <Route path="students/:studentId/dictation/:attemptId" element={<TeacherDictationAttemptPage />} />
    {MOVED_TO_ADMIN.map((path) => (
      <Route key={path} path={path} element={<Navigate to={`/admin/${path}`} replace />} />
    ))}
    <Route path="exams/:examId/edit" element={<MovedExamEdit />} />
    <Route path="*" element={<Navigate to="/teacher/classes" replace />} />
  </>
)

const adminRoutes = (
  <Route element={<RequireAdmin />}>
    <Route path="exams" element={<AdminExams />} />
    <Route path="exams/new" element={<AdminImportExam />} />
    <Route path="exams/:examId/edit" element={<AdminEditExam />} />
    <Route path="practice" element={<AdminPracticeDashboard />} />
    <Route path="scores" element={<AdminScores />} />
    <Route path="tools/pdf-cutter" element={<AdminToolsPdfCutter />} />
    <Route path="students" element={<AdminStudents />} />
    <Route path="users" element={<AdminUsers />} />
    <Route path="*" element={<Navigate to="/admin/exams" replace />} />
  </Route>
)

export default function StaffApp({ area }: { area: 'teacher' | 'admin' }) {
  const session = useSession()
  const userId = session.status === 'signed-in' ? session.userId : null

  return (
    <QueryClientProvider client={clientFor(userId)}>
      <Routes>
        {area === 'teacher' && <Route path="login" element={<TeacherLogin />} />}
        <Route
          element={
            <RequireStaff>
              <StaffShell>
                <Outlet />
              </StaffShell>
            </RequireStaff>
          }
        >
          {area === 'teacher' ? teacherRoutes : adminRoutes}
        </Route>
      </Routes>
    </QueryClientProvider>
  )
}
