import { ArrowRight, Search } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { inputClass } from '../components/styles'
import { Badge, Button, ButtonLink, Card, CardHeader, Field, PageHeader } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { analyzeJobText } from '../lib/api'
import type { JobInsight } from '../lib/types'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-border p-4">
      <dt className="text-caption text-foggy">{label}</dt>
      <dd className="mt-1 text-body font-semibold">{value}</dd>
    </div>
  )
}

export function JobAnalyzer() {
  const { t } = useI18n()
  const ids = { text: useId() }
  const [draft, setDraft] = useState('')
  const [insight, setInsight] = useState<JobInsight | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (draft.trim().split(/\s+/).length < 25) {
      setError('Paste at least a short paragraph (25 words) so there is something to analyze.')
      return
    }
    setError('')
    setBusy(true)
    try {
      setInsight(await analyzeJobText(draft))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The analysis failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow={t('nav.job')} title="Understand the job first" description="Paste a job description to see what it asks for: required and preferred skills, seniority, key terms and responsibilities." />
      <Card aria-labelledby="ja-form">
        <CardHeader id="ja-form" title="Job description" />
        <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5" noValidate>
          <Field label="Paste the description" htmlFor={ids.text}>
            <textarea
              id={ids.text}
              name="description"
              rows={10}
              className={inputClass}
              value={draft}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${ids.text}-err` : undefined}
              onChange={(e) => {
                setDraft(e.target.value)
                if (error) setError('')
              }}
            />
          </Field>
          <p id={`${ids.text}-err`} role="alert" className="text-caption text-danger empty:hidden">
            {error}
          </p>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              <Search size={16} aria-hidden="true" />
              {busy ? 'Analyzing...' : 'Analyze job'}
            </Button>
          </div>
        </form>
      </Card>

      {insight && (
        <div className="flex flex-col gap-6" aria-live="polite">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Seniority" value={insight.seniority} />
            <Stat label="Experience asked" value={insight.years ? `${insight.years}+ years` : 'Not stated'} />
            <Stat label="Work mode" value={insight.workMode} />
            <Stat label="Length" value={`${insight.words} words`} />
          </dl>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card aria-labelledby="ja-req">
              <CardHeader id="ja-req" title="Required skills" description={`${insight.required.length} detected`} />
              <div className="flex flex-wrap gap-2 p-5">
                {insight.required.length ? insight.required.map((s) => <Badge key={s.name} tone="brand">{s.name}</Badge>) : <p className="text-foggy">No known skills detected as required.</p>}
              </div>
            </Card>
            <Card aria-labelledby="ja-pref">
              <CardHeader id="ja-pref" title="Preferred skills" description={`${insight.preferred.length} detected`} />
              <div className="flex flex-wrap gap-2 p-5">
                {insight.preferred.length ? insight.preferred.map((s) => <Badge key={s.name}>{s.name}</Badge>) : <p className="text-foggy">None marked as nice to have.</p>}
              </div>
            </Card>
            <Card aria-labelledby="ja-kw">
              <CardHeader id="ja-kw" title="Key terms" description="Most repeated words outside the skills list." />
              <div className="flex flex-wrap gap-2 p-5">
                {insight.keywords.map((k) => (
                  <Badge key={k}>{k}</Badge>
                ))}
              </div>
            </Card>
            <Card aria-labelledby="ja-resp">
              <CardHeader id="ja-resp" title="Responsibilities" />
              <ul className="list-disc space-y-2 p-5 pl-9">
                {insight.responsibilities.length ? insight.responsibilities.map((r) => <li key={r}>{r}</li>) : <li className="list-none text-foggy">No bullet-style responsibilities found.</li>}
              </ul>
            </Card>
          </div>
          <div className="flex justify-end">
            <ButtonLink to="/analyze">
              Score my resume against this
              <ArrowRight size={16} aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  )
}
