import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AuthPage } from './pages/AuthPage'
import { StudentDashboard } from './pages/StudentDashboard'
import { TeacherDashboard } from './pages/TeacherDashboard'
import { SessionPage } from './pages/SessionPage'
import { AssessmentPage } from './pages/AssessmentPage'
import { AssessmentManager } from './pages/AssessmentManager'
import { MediaManager } from './pages/MediaManager'
import { ResultsPage } from './pages/ResultsPage'
import { TeacherSessionPreview } from './pages/TeacherSessionPreview'

export default function App() {
  return <Routes><Route path="/login" element={<AuthPage mode="login"/>}/><Route path="/register" element={<AuthPage mode="register"/>}/><Route element={<ProtectedRoute role="student"/>}><Route path="/student" element={<StudentDashboard/>}/><Route path="/progress" element={<ResultsPage/>}/><Route path="/session/:number" element={<SessionPage/>}/><Route path="/assessment/:id" element={<AssessmentPage/>}/></Route><Route element={<ProtectedRoute role="teacher"/>}><Route path="/teacher" element={<TeacherDashboard/>}/><Route path="/teacher/preview/:number" element={<TeacherSessionPreview/>}/><Route path="/teacher/assessment/:id" element={<AssessmentManager/>}/><Route path="/teacher/media/:number" element={<MediaManager/>}/></Route><Route path="*" element={<Navigate to="/login" replace/>}/></Routes>
}
