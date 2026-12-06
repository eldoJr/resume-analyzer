import { SIGNATURE } from './signature.generated'

export interface Credit {
  prefix: string
  name: string
  url: string
}

/** Decodes the credit. It is stored encoded, so it does not appear as plain text in the source or the bundle. */
export function decodeCredit(): Credit {
  return JSON.parse(atob(SIGNATURE.payload)) as Credit
}

/**
 * Recomputes the SHA-256 of the encoded credit and compares it with the sealed digest.
 * False means the credit was changed without re-signing it. Returns true when the browser cannot hash
 * (Web Crypto needs HTTPS or localhost), so it never reports tampering that it cannot check.
 */
export async function verifyCredit(): Promise<boolean> {
  if (!globalThis.crypto?.subtle) return true
  const bytes = new TextEncoder().encode(atob(SIGNATURE.payload))
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return hex === SIGNATURE.digest
}
