import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

interface AiStatus {
  enabled: boolean
  provider: string
  model: string | null
}
interface AiState {
  /** The server has an NVIDIA key configured. */
  enabled: boolean
  /** The user agreed to send text to the provider. Held in memory for the session only. */
  consent: boolean
  setConsent: (v: boolean) => void
  /** enabled and consented: AI buttons can run. */
  ready: boolean
}
const Ctx = createContext<AiState | null>(null)

export function AiProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState(false)
  const status = useQuery({
    queryKey: ['ai-status'],
    queryFn: async (): Promise<AiStatus> => {
      const res = await fetch('/api/ai/status')
      if (!res.ok) throw new Error('unavailable')
      return res.json()
    },
    retry: false,
    staleTime: 60_000,
  })
  const enabled = status.data?.enabled ?? false
  const value = useMemo(() => ({ enabled, consent, setConsent, ready: enabled && consent }), [enabled, consent])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAi() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAi must be used inside AiProvider')
  return ctx
}
