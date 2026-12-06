import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiCall as call } from './http'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

export interface User {
  name: string
  email: string
  emailVerified: boolean
}
interface AccountState {
  user: User | null
  /** True until the first session check finishes. */
  loading: boolean
  premium: boolean
  setPremium: (v: boolean) => void
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  updateName: (name: string) => Promise<void>
  deleteAccount: (password: string) => Promise<void>
  forgotPassword: (email: string) => Promise<void>
  resendVerification: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}
const Ctx = createContext<AccountState | null>(null)

/**
 * Accounts live on the server (httpOnly session cookie). Premium is still a demo switch held in memory
 * until billing exists.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [premium, setPremium] = useState(false)
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async (): Promise<User | null> => {
      const res = await fetch('/api/auth/me')
      if (res.status === 401) return null
      if (!res.ok) throw new Error('unavailable')
      return res.json()
    },
    retry: false,
    staleTime: 5 * 60_000,
  })
  const user = me.data ?? null

  const setUser = useCallback(
    (u: User | null) => {
      qc.setQueryData(['me'], u)
    },
    [qc],
  )
  const login = useCallback(async (email: string, password: string) => setUser(await call<User>('POST', '/api/auth/login', { email, password })), [setUser])
  const register = useCallback(async (name: string, email: string, password: string) => setUser(await call<User>('POST', '/api/auth/register', { name, email, password })), [setUser])
  const logout = useCallback(async () => {
    await call('POST', '/api/auth/logout')
    setUser(null)
    setPremium(false)
    qc.removeQueries({ queryKey: ['saved-reports'] })
  }, [qc, setUser])
  const updateName = useCallback(async (name: string) => setUser(await call<User>('PATCH', '/api/auth/me', { name })), [setUser])
  const deleteAccount = useCallback(
    async (password: string) => {
      await call('DELETE', '/api/auth/me', { password })
      setUser(null)
      setPremium(false)
      qc.removeQueries({ queryKey: ['saved-reports'] })
    },
    [qc, setUser],
  )

  const forgotPassword = useCallback(async (email: string) => {
    await call('POST', '/api/auth/forgot-password', { email })
  }, [])
  const resendVerification = useCallback(async () => {
    await call('POST', '/api/auth/resend-verification')
  }, [])
  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await call('POST', '/api/auth/change-password', { currentPassword, newPassword })
  }, [])

  const value = useMemo(
    () => ({ user, loading: me.isPending, premium, setPremium, login, register, logout, updateName, deleteAccount, forgotPassword, resendVerification, changePassword }),
    [user, me.isPending, premium, login, register, logout, updateName, deleteAccount, forgotPassword, resendVerification, changePassword],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAccount() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAccount must be used inside AccountProvider')
  return ctx
}
