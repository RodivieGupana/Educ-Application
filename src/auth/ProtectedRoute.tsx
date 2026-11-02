import { Navigate, Outlet } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from './AuthProvider'
import type { Role } from '../types/database'

export function ProtectedRoute({ role }: { role?: Role }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center"><LoaderCircle className="animate-spin text-leaf" size={36} /></div>
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <div className="grid min-h-screen place-items-center p-6 text-center">Your account profile could not be loaded. Please sign out and contact your teacher if this continues.</div>
  if (profile.role === 'teacher' && !profile.teacher_authorized) return <div className="grid min-h-screen place-items-center p-6 text-center">This teacher account has not been authorized. Ask the school administrator to approve access.</div>
  if (role && profile.role !== role) return <Navigate to={profile.role === 'teacher' ? '/teacher' : '/student'} replace />
  return <Outlet />
}
