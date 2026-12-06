import { Check } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Button, Card, CardHeader, Field, PageHeader, Switch } from '../components/ui'
import { inputClass } from '../components/styles'
import { useQuery } from '@tanstack/react-query'
import { getScoring } from '../lib/api'
import { useAccount } from '../lib/account'


export function Settings() {
  const scoring = useQuery({ queryKey: ['scoring'], queryFn: getScoring, staleTime: Infinity })
  const ids = { name: useId(), email: useId(), role: useId() }
  const { user, updateName } = useAccount()
  const [draft, setDraft] = useState<{ name?: string; role: string }>({ role: '' })
  // Name and email come from the account; the draft only holds what the user has typed.
  const profile = { name: draft.name ?? user?.name ?? '', email: user?.email ?? '', role: draft.role }
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const [prefs, setPrefs] = useState({ highlight: true, tips: true, digest: false })

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaveError('')
    try {
      if (user && profile.name.trim() !== user.name) await updateName(profile.name.trim())
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save.')
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHeader eyebrow="Settings" title="Account and preferences" />

      <Card aria-labelledby="profile-title">
        <CardHeader id="profile-title" title="Profile" description={user ? 'Your name appears in greetings and cover letters.' : 'Sign in from the Account page to edit your profile.'} />
        <form onSubmit={save} className="flex flex-col gap-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor={ids.name}>
              <input id={ids.name} name="name" autoComplete="name" required disabled={!user} className={inputClass} value={profile.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Email" htmlFor={ids.email}>
              <input
                id={ids.email}
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                readOnly
                disabled={!user}
                className={inputClass}
                value={profile.email}
                onChange={() => undefined}
              />
            </Field>
          </div>
          <Field label="Target role" htmlFor={ids.role} hint="Shown on your overview and used to suggest example jobs." optional>
            <input id={ids.role} name="role" autoComplete="organization-title" className={inputClass} value={profile.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} />
          </Field>
          <div className="flex items-center justify-end gap-3">
            <p role="status" className="text-caption text-success">
              {saved && (
                <span className="inline-flex items-center gap-1">
                  <Check size={13} aria-hidden="true" /> Saved
                </span>
              )}
            </p>
            <p role="alert" className="text-caption text-danger empty:hidden">{saveError}</p>
            <Button type="submit" disabled={!user}>Save changes</Button>
          </div>
        </form>
      </Card>

      <Card aria-labelledby="prefs-title">
        <CardHeader id="prefs-title" title="Preferences" />
        <div className="divide-y divide-border px-5">
          <Switch id="pref-highlight" label="Highlight matched skills" description="Mark skills from the job in your resume text." checked={prefs.highlight} onChange={(v) => setPrefs({ ...prefs, highlight: v })} />
          <Switch id="pref-tips" label="Show writing tips" description="Short guidance next to each recommendation." checked={prefs.tips} onChange={(v) => setPrefs({ ...prefs, tips: v })} />
          <Switch id="pref-digest" label="Weekly progress email" description="A summary of your scores every Monday." checked={prefs.digest} onChange={(v) => setPrefs({ ...prefs, digest: v })} />
        </div>
      </Card>

      <Card aria-labelledby="method-title">
        <CardHeader id="method-title" title="How scores are calculated" description="The overall score is a weighted average of five measures." />
        <table className="mt-3 w-full text-left">
          <caption className="sr-only">Scoring weights</caption>
          <thead className="text-caption text-foggy">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">Measure</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">Weight</th>
            </tr>
          </thead>
          <tbody>
            {scoring.isPending && (
              <tr><td colSpan={2} className="px-5 py-3 text-foggy">Loading...</td></tr>
            )}
            {scoring.isError && (
              <tr><td colSpan={2} className="px-5 py-3 text-danger">The scoring weights could not be loaded.</td></tr>
            )}
            {(scoring.data ?? []).map((w) => (
              <tr key={w.key} className="border-t border-border align-top">
                <th scope="row" className="px-5 py-3 font-normal">
                  <span className="block font-medium">{w.label}</span>
                  <span className="block text-caption text-foggy">{w.how}</span>
                </th>
                <td className="px-5 py-3 text-right font-semibold tabular-nums">{Math.round(w.weight * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-border px-5 py-4 text-caption text-foggy">
          These weights are starting assumptions that we test and refine. Scores describe how well a document matches a job and never predict hiring outcomes.
        </p>
      </Card>

      <Card aria-labelledby="privacy-title">
        <CardHeader id="privacy-title" title="Privacy" />
        <ul className="flex flex-col gap-2 p-5 text-foggy">
          <li>Resumes are processed in memory and are never written to disk.</li>
          <li>Resume content is never logged.</li>
          <li>Reports exist only in this browser tab unless you are signed in and choose to save one.</li>
          <li>Saved reports include your resume text. Delete a report, or your whole account, from the Account page at any time.</li>
          <li>AI drafting is optional. When on, the text for that request is sent to NVIDIA NIM and is not stored.</li>
        </ul>
      </Card>
    </div>
  )
}
