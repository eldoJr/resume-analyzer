import { LogIn, LogOut, MailWarning, Sparkles, Trash2 } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { ReportsTable } from '../components/ReportsTable'
import { inputClass } from '../components/styles'
import { Badge, Button, ButtonLink, Card, CardHeader, Field, PageHeader, Select, Switch } from '../components/ui'
import { useAccount } from '../lib/account'
import { LANGS, useI18n } from '../lib/i18n'
import { useReports } from '../lib/reports'

type Mode = 'in' | 'up' | 'forgot'

function SignIn() {
  const { login, register, forgotPassword } = useAccount()
  const ids = { email: useId(), pw: useId(), name: useId() }
  const [mode, setMode] = useState<Mode>('in')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')

  function switchMode(next: Mode) {
    setMode(next)
    setErrors({})
    setFormError('')
    setSentTo('')
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') ?? '').trim()
    const pw = String(data.get('password') ?? '')
    const name = String(data.get('name') ?? '').trim()
    const next: Record<string, string> = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.'
    if (mode === 'up' && pw.length < 10) next.password = 'Use at least 10 characters.'
    if (mode === 'in' && !pw) next.password = 'Enter your password.'
    if (mode === 'up' && !name) next.name = 'Enter your name.'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length) {
      ;(form.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus()
      return
    }
    setBusy(true)
    try {
      if (mode === 'in') await login(email, pw)
      else if (mode === 'up') await register(name, email, pw)
      else {
        await forgotPassword(email)
        setSentTo(email)
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create an account' : 'Reset your password'
  const description =
    mode === 'forgot' ? 'Enter your email and we will send you a link to choose a new password.' : 'Save reports to your account and open them from any device.'

  if (sentTo) {
    return (
      <Card aria-labelledby="acc-in" className="mx-auto w-full max-w-md">
        <CardHeader id="acc-in" title="Check your email" />
        <div className="flex flex-col gap-4 p-5" role="status">
          <p>
            If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. It works once and expires in an hour.
          </p>
          <Button variant="secondary" onClick={() => switchMode('in')}>Back to sign in</Button>
        </div>
      </Card>
    )
  }

  return (
    <Card aria-labelledby="acc-in" className="mx-auto w-full max-w-md">
      <CardHeader id="acc-in" title={title} description={description} />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-5">
        {mode === 'up' && (
          <Field label="Full name" htmlFor={ids.name}>
            <input id={ids.name} name="name" autoComplete="name" className={inputClass} aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? `${ids.name}-e` : undefined} />
            <p id={`${ids.name}-e`} className="text-caption text-danger empty:hidden">{errors.name}</p>
          </Field>
        )}
        <Field label="Email" htmlFor={ids.email}>
          <input id={ids.email} name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className={inputClass} aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? `${ids.email}-e` : undefined} />
          <p id={`${ids.email}-e`} className="text-caption text-danger empty:hidden">{errors.email}</p>
        </Field>
        {mode !== 'forgot' && (
          <Field label="Password" htmlFor={ids.pw} hint={mode === 'up' ? 'At least 10 characters.' : undefined}>
            <input id={ids.pw} name="password" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} className={inputClass} aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? `${ids.pw}-e` : undefined} />
            <p id={`${ids.pw}-e`} className="text-caption text-danger empty:hidden">{errors.password}</p>
          </Field>
        )}
        <p role="alert" className="text-small text-danger empty:hidden">{formError}</p>
        <Button type="submit" disabled={busy}>
          <LogIn size={16} aria-hidden="true" />
          {busy ? 'Please wait...' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}
        </Button>
        {mode === 'in' && (
          <button type="button" className="text-small underline" onClick={() => switchMode('forgot')}>
            Forgot your password?
          </button>
        )}
        <button type="button" className="text-small underline" onClick={() => switchMode(mode === 'up' || mode === 'forgot' ? 'in' : 'up')}>
          {mode === 'in' ? 'New here? Create an account' : 'Back to sign in'}
        </button>
      </form>
    </Card>
  )
}

function VerifyBanner({ email }: { email: string }) {
  const { resendVerification } = useAccount()
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  async function resend() {
    setState('sending')
    setError('')
    try {
      await resendVerification()
      setState('sent')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setState('idle')
    }
  }
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-[#fdf1e6] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div role="status">
        <p className="flex items-center gap-2 font-medium text-warning">
          <MailWarning size={16} aria-hidden="true" />
          Verify your email to save reports
        </p>
        <p className="text-small text-foggy">
          {state === 'sent' ? `A new link was sent to ${email}.` : `We sent a link to ${email}. Open it to confirm this address.`}
        </p>
        <p role="alert" className="text-caption text-danger empty:hidden">{error}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={resend} disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending...' : 'Resend email'}
      </Button>
    </div>
  )
}

function ChangePassword() {
  const { changePassword } = useAccount()
  const ids = { cur: useId(), next: useId() }
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const current = String(data.get('current') ?? '')
    const next = String(data.get('next') ?? '')
    setDone(false)
    if (next.length < 10) {
      setError('Use at least 10 characters for the new password.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await changePassword(current, next)
      form.reset()
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby="acc-pw" className="lg:col-span-2">
      <CardHeader id="acc-pw" title="Password" description="Changing it signs you out on your other devices." />
      <form onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Current password" htmlFor={ids.cur}>
          <input id={ids.cur} name="current" type="password" autoComplete="current-password" required className={inputClass} />
        </Field>
        <Field label="New password" htmlFor={ids.next} hint="At least 10 characters.">
          <input id={ids.next} name="next" type="password" autoComplete="new-password" required className={inputClass} />
        </Field>
        <div className="flex items-center justify-end gap-3 sm:col-span-2">
          <p role="status" className="text-caption text-success empty:hidden">{done ? 'Password changed.' : ''}</p>
          <p role="alert" className="text-caption text-danger empty:hidden">{error}</p>
          <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Change password'}</Button>
        </div>
      </form>
    </Card>
  )
}

function DeleteAccount() {
  const { deleteAccount } = useAccount()
  const ref = useRef<HTMLDialogElement>(null)
  const pwId = useId()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const pw = String(new FormData(e.currentTarget).get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      await deleteAccount(pw)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => ref.current?.showModal()}>
        <Trash2 size={14} aria-hidden="true" />
        Delete account
      </Button>
      <dialog ref={ref} aria-labelledby={`${pwId}-t`} className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-border p-0 backdrop:bg-black/40">
        <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
          <h2 id={`${pwId}-t`} className="text-heading-2 font-semibold">Delete your account?</h2>
          <p className="text-foggy">This permanently removes your account and every saved report, including the resume text stored in them. It cannot be undone.</p>
          <Field label="Confirm with your password" htmlFor={pwId}>
            <input id={pwId} name="password" type="password" autoComplete="current-password" required className={inputClass} />
          </Field>
          <p role="alert" className="text-small text-danger empty:hidden">{error}</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => ref.current?.close()}>Cancel</Button>
            <Button type="submit" disabled={busy} className="bg-danger hover:bg-danger/90">{busy ? 'Deleting...' : 'Delete everything'}</Button>
          </div>
        </form>
      </dialog>
    </>
  )
}

export function Account() {
  const { t, lang, setLang } = useI18n()
  const { user, loading, logout, premium, setPremium } = useAccount()
  const { reports, removeReport, savedIds } = useReports()
  const langId = useId()

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Account" title="Account and history" description="Your profile, plan and every analysis from this session." />
      {loading ? (
        <p className="text-foggy">Checking your session...</p>
      ) : !user ? (
        <SignIn />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {!user.emailVerified && (
            <div className="lg:col-span-2">
              <VerifyBanner email={user.email} />
            </div>
          )}
          <Card aria-labelledby="acc-prof">
            <CardHeader id="acc-prof" title="Profile" action={<Badge tone={premium ? 'brand' : 'neutral'}>{premium ? 'Premium' : 'Free'}</Badge>} />
            <div className="flex flex-col gap-4 p-5">
              <div>
                <p className="font-semibold">{user.name}</p>
                <p className="text-small text-foggy">{user.email}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink to="/settings" variant="secondary" size="sm">Edit profile</ButtonLink>
                <DeleteAccount />
                <Button variant="secondary" size="sm" onClick={() => void logout()}>
                  <LogOut size={14} aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </div>
          </Card>
          <Card aria-labelledby="acc-prem">
            <CardHeader id="acc-prem" title="Premium templates" description="Executive and Sidebar layouts in the resume builder." />
            <div className="px-5">
              <Switch id="premium" checked={premium} onChange={setPremium} label="Premium access" description="Demo switch. Billing arrives with the backend." />
            </div>
            <p className="flex items-center gap-2 px-5 pb-5 text-caption text-foggy">
              <Sparkles size={14} aria-hidden="true" />
              Premium is a demo switch until billing is connected.
            </p>
          </Card>
          <ChangePassword />
          <Card aria-labelledby="acc-lang" className="lg:col-span-2">
            <CardHeader id="acc-lang" title="Language" description="Interface language. Resume and letter language are chosen where you create them." />
            <div className="max-w-xs p-5">
              <Field label={t('lang.label')} htmlFor={langId}>
                <Select id={langId} name="language" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>
        </div>
      )}
      <Card aria-labelledby="acc-hist">
        <CardHeader id="acc-hist" title="History" description={user ? `${savedIds.size} saved to your account. Other reports exist only in this tab.` : "Reports are held in memory and clear when you close the tab. Sign in to save them."} />
        <div className="p-2">
          <ReportsTable reports={reports} caption="Analysis history" />
        </div>
        {reports.length > 0 && (
          <div className="flex justify-end px-5 pb-5">
            <Button variant="ghost" size="sm" onClick={() => void Promise.all(reports.map((r) => removeReport(r.id)))}>Clear history</Button>
          </div>
        )}
      </Card>
    </div>
  )
}
