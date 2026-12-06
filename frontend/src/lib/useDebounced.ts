import { useEffect, useState } from 'react'

/** The value after it has stopped changing for `ms`. Keeps live checks from firing on every keystroke. */
export function useDebounced<T>(value: T, ms = 600): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return debounced
}
