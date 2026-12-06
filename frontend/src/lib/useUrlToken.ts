import { useEffect, useState } from 'react'

/**
 * Reads ?token= and then removes it from the address bar, so the one-time link is not left in history,
 * screenshots or copied URLs. Reading is pure; only the effect changes the URL, which is safe to repeat.
 */
export function useUrlToken(): string {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '')
  useEffect(() => {
    if (window.location.search.includes('token=')) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  return token
}
