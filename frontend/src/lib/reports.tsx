import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useAccount } from './account'
import type { Analysis } from './types'

interface ReportsState {
  reports: Analysis[]
  /** Ids of reports stored in the signed-in user's account. */
  savedIds: ReadonlySet<string>
  /** Without `save`, the report lives in this tab only. Saving needs a signed-in user. */
  addReport: (report: Analysis, opts?: { save?: boolean }) => Promise<void>
  removeReport: (id: string) => Promise<void>
  getReport: (id: string) => Analysis | undefined
}
const ReportsContext = createContext<ReportsState | null>(null)

const SAVED_KEY = ['saved-reports']

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new Error('Could not reach the server. Please try again.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'Something went wrong. Please try again.')
  }
  return res
}

/**
 * Session reports live in memory and clear with the tab. A signed-in user can choose to save a report,
 * which stores it (including the resume text) in their account until they delete it.
 */
export function ReportsProvider({ children }: { children: ReactNode }) {
  const { user } = useAccount()
  const qc = useQueryClient()
  const [session, setSession] = useState<Analysis[]>([])
  const saved = useQuery({
    queryKey: SAVED_KEY,
    queryFn: async (): Promise<Analysis[]> => (await request('GET', '/api/reports')).json(),
    enabled: !!user,
    staleTime: 60_000,
  })
  const savedList = useMemo(() => (user ? (saved.data ?? []) : []), [user, saved.data])
  const savedIds = useMemo(() => new Set(savedList.map((r) => r.id)), [savedList])

  const reports = useMemo(() => {
    return [...session, ...savedList].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [session, savedList])

  const addReport = useCallback(
    async (r: Analysis, opts?: { save?: boolean }) => {
      if (opts?.save && user) {
        const stored: Analysis = await (await request('POST', '/api/reports', r)).json()
        qc.setQueryData<Analysis[]>(SAVED_KEY, (prev) => [stored, ...(prev ?? []).filter((x) => x.id !== stored.id)])
      } else {
        setSession((prev) => [r, ...prev])
      }
    },
    [user, qc],
  )
  const removeReport = useCallback(
    async (id: string) => {
      if (savedIds.has(id)) {
        await request('DELETE', `/api/reports/${encodeURIComponent(id)}`)
        qc.setQueryData<Analysis[]>(SAVED_KEY, (prev) => (prev ?? []).filter((x) => x.id !== id))
      } else {
        setSession((prev) => prev.filter((x) => x.id !== id))
      }
    },
    [savedIds, qc],
  )
  const getReport = useCallback((id: string) => reports.find((r) => r.id === id), [reports])
  const value = useMemo(() => ({ reports, savedIds, addReport, removeReport, getReport }), [reports, savedIds, addReport, removeReport, getReport])
  return <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useReports() {
  const ctx = useContext(ReportsContext)
  if (!ctx) throw new Error('useReports must be used inside ReportsProvider')
  return ctx
}
