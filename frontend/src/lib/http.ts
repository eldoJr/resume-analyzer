/** JSON request helper for the account endpoints. Throws an Error whose message is safe to show to users. */
export async function apiCall<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new Error('Could not reach the server. Please try again.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    const detail = data?.detail
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? 'Please check the details you entered.' : 'Something went wrong. Please try again.')
  }
  return res.status === 204 || res.status === 202 ? (undefined as T) : res.json()
}
