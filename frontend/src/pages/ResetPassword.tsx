import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { inputClass } from '../components/styles'
import { Button, ButtonLink, Card, CardHeader, Field, PageHeader } from '../components/ui'
import { apiCall } from '../lib/http'
import { useUrlToken } from '../lib/useUrlToken'

export function ResetPassword() {
  const token = useUrlToken()
  const ids = { pw: useId(), again: useId() }
  const [error, setError] = useState('')
  const reset = useMutation({ mutationFn: (password: string) => apiCall('POST', '/api/auth/reset-password', { token, password }) })

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const pw = String(data.get('password') ?? '')
    if (pw.length < 10) return setError('Use at least 10 characters.')
    if (pw !== String(data.get('again') ?? '')) return setError('The two passwords do not match.')
    setError('')
    reset.mutate(pw)
  }

  const serverError = reset.error instanceof Error ? reset.error.message : ''
  return (
    <div className="mx-auto flex max-w-md flex-col gap-8">
      <PageHeader eyebrow="Account" title="Choose a new password" />
      {reset.isSuccess ? (
        <Card as="div" className="flex flex-col items-center gap-3 p-8 text-center">
          <div role="status" className="flex flex-col items-center gap-3">
            <CheckCircle2 size={32} className="text-success" aria-hidden="true" />
            <p className="font-semibold">Your password was changed.</p>
            <p className="text-foggy">You were signed out everywhere. Sign in with your new password.</p>
          </div>
          <ButtonLink to="/account">Sign in</ButtonLink>
        </Card>
      ) : !token ? (
        <Card as="div" className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-semibold">This reset link is incomplete.</p>
          <p className="text-foggy">Request a new one from the sign-in form.</p>
          <ButtonLink to="/account" variant="secondary">Go to sign in</ButtonLink>
        </Card>
      ) : (
        <Card aria-labelledby="rp">
          <CardHeader id="rp" title="New password" description="The link works once. Choose something you do not use elsewhere." />
          <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
            <Field label="New password" htmlFor={ids.pw} hint="At least 10 characters.">
              <input id={ids.pw} name="password" type="password" autoComplete="new-password" required className={inputClass} />
            </Field>
            <Field label="Repeat the password" htmlFor={ids.again}>
              <input id={ids.again} name="again" type="password" autoComplete="new-password" required className={inputClass} />
            </Field>
            <p role="alert" className="text-small text-danger empty:hidden">{error || serverError}</p>
            <Button type="submit" disabled={reset.isPending}>{reset.isPending ? 'Saving...' : 'Change password'}</Button>
          </form>
        </Card>
      )}
    </div>
  )
}
