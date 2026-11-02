import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '../lib/api'
import type { Profile } from '../types/database'

type AuthValue = { session: boolean; profile: Profile | null; loading: boolean; refreshProfile: () => Promise<void>; setAuthenticatedProfile: (profile: Profile) => void; signOut: () => Promise<void> }
const AuthContext = createContext<AuthValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = async () => {
    try { setProfile((await api.me()).profile) }
    catch { setProfile(null) }
  }

  useEffect(() => {
    loadProfile().finally(() => setLoading(false))
  }, [])

  const signOut = async () => { await api.logout(); setProfile(null) }
  return <AuthContext.Provider value={{ session: Boolean(profile), profile, loading, refreshProfile: loadProfile, setAuthenticatedProfile: setProfile, signOut }}>{children}</AuthContext.Provider>
}

// Context and hook intentionally live together so the provider remains easy to trace.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
