import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useEffect } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ButtonLink, Card, PageHeader } from '../components/ui'
import { apiCall } from '../lib/http'
import { useUrlToken } from '../lib/useUrlToken'

export function VerifyEmail() {
  const token = useUrlToken()
  const qc = useQueryClient()
  const verify = useMutation({
    mutationFn: () => apiCall('POST', '/api/auth/verify-email', { token }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  })
  // The link is single-use, so run it exactly once even though StrictMode mounts effects twice in development.
  const { mutate, isIdle } = verify
  useEffect(() => {
    if (token && isIdle) mutate()
  }, [token, isIdle, mutate])

  const failed = !token || verify.isError
  return (
    <div className="mx-auto flex max-w-md flex-col gap-8">
      <PageHeader eyebrow="Account" title="Confirm your email" />
      <Card as="div" className="flex flex-col items-center gap-3 p-8 text-center">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
          {verify.isSuccess ? (
            <>
              <CheckCircle2 size={32} className="text-success" aria-hidden="true" />
              <p className="font-semibold">Your email is confirmed.</p>
              <p className="text-foggy">You can now save reports to your account.</p>
            </>
          ) : failed ? (
            <>
              <XCircle size={32} className="text-danger" aria-hidden="true" />
              <p className="font-semibold">This link did not work.</p>
              <p className="text-foggy">{!token ? 'The link is incomplete.' : verify.error instanceof Error ? verify.error.message : ''}</p>
            </>
          ) : (
            <p className="text-foggy">Confirming...</p>
          )}
        </div>
        <ButtonLink to="/account" variant={verify.isSuccess ? 'primary' : 'secondary'}>Go to your account</ButtonLink>
      </Card>
    </div>
  )
}
