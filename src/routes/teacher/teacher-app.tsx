import { useMemo } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useSession } from '@/features/auth/use-session'
import { RequireAdmin, RequireStaff } from '@/features/teacher/require-role'
import { TeacherShell } from './teacher-shell'
import { TeacherLogin } from './login'
import { TeacherClassDetail } from './class-detail'
import { TeacherClasses } from './classes'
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

const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
})

// Provider lives only in the /teacher subtree so student routes can never use TanStack Query.
export default function TeacherApp() {
  const session = useSession()
  const userId = session.status === 'signed-in' ? session.userId : null
  // One cache per account: the next person on this tab must not see the previous one's data.
  const queryClient = useMemo(createQueryClient, [userId])

  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="login" element={<TeacherLogin />} />

        <Route
          element={
            <RequireStaff>
              <TeacherShell />
            </RequireStaff>
          }
        >
          <Route path="classes" element={<TeacherClasses />} />
          <Route path="classes/:classId" element={<TeacherClassDetail />} />
          <Route path="students/:studentId" element={<TeacherStudentDetail />} />
          <Route path="students/:studentId/practice/:attemptId" element={<TeacherPracticeAttemptPage />} />
          <Route path="students/:studentId/dictation/:attemptId" element={<TeacherDictationAttemptPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="students" element={<TeacherStudents />} />
            <Route path="exams" element={<TeacherExams />} />
            <Route path="exams/new" element={<TeacherImportExam />} />
            <Route path="exams/:examId/edit" element={<TeacherEditExam />} />
            <Route path="practice" element={<TeacherPracticeDashboard />} />
            <Route path="scores" element={<TeacherScores />} />
            <Route path="tools/pdf-cutter" element={<TeacherToolsPdfCutter />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/teacher/classes" replace />} />
      </Routes>
    </QueryClientProvider>
  )
}
