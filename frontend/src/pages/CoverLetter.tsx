import { useMutation } from '@tanstack/react-query'
import { Download, FileDown, PencilLine, RefreshCw, Sparkles, Wand2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useLocation } from 'react-router'
import { AiConsent } from '../components/AiConsent'
import { CopyButton } from '../components/CopyButton'
import { AutoGrowTextarea, LetterBody, LetterHead, type LetterMeta } from '../components/LetterPaper'
import { NeedsReport, ReportSelect } from '../components/Pickers'
import { PrintPortal } from '../components/print/PrintPortal'
import { docTitle } from '../components/print/printUtils'
import { inputClass, scoreTone } from '../components/styles'
import { Badge, Button, Card, Field, PageHeader, Select } from '../components/ui'
import { useAccount } from '../lib/account'
import { useAi } from '../lib/ai'
import { aiCoverLetter } from '../lib/aiApi'
import { getCoverLetterTemplate } from '../lib/api'
import { cx } from '../lib/format'
import { LANGS, useI18n, type Lang } from '../lib/i18n'
import { useReports } from '../lib/reports'
import type { Tone } from '../lib/types'

const TONES: { id: Tone; label: string; hint: string }[] = [
  { id: 'formal', label: 'Formal', hint: 'Traditional and concise' },
  { id: 'friendly', label: 'Friendly', hint: 'Warm, still professional' },
]

/** Subject line and recipient wording follow the letter language. */
const META_COPY: Record<Lang, { subject: (t: string) => string; team: string }> = {
  en: { subject: (t) => `Application for ${t}`, team: 'Hiring team' },
  es: { subject: (t) => `Candidatura para ${t}`, team: 'Equipo de selección' },
  fr: { subject: (t) => `Candidature au poste de ${t}`, team: 'Équipe de recrutement' },
  de: { subject: (t) => `Bewerbung als ${t}`, team: 'Personalabteilung' },
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-t border-border px-5 py-5 first:border-t-0 sm:px-6">
      <p className="text-caption font-semibold tracking-wide text-foggy uppercase">{title}</p>
      {children}
    </div>
  )
}

export function CoverLetter() {
  const { t, lang: uiLang } = useI18n()
  const { reports } = useReports()
  const { user } = useAccount()
  const location = useLocation()
  const ids = { report: useId(), lang: useId(), name: useId(), email: useId(), phone: useId(), place: useId(), extra: useId(), out: useId() }
  const [reportId, setReportId] = useState<string>((location.state as { reportId?: string } | null)?.reportId ?? reports[0]?.id ?? '')
  const [lang, setLang] = useState<Lang>(uiLang)
  const [tone, setTone] = useState<Tone>('formal')
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState('')
  const [place, setPlace] = useState('')
  const [extra, setExtra] = useState('')
  const [letter, setLetter] = useState('')
  const [genKey, setGenKey] = useState('')
  const [today] = useState(() => new Date())
  const report = reports.find((r) => r.id === reportId)
  const { ready } = useAi()

  // Settings that change the generated text. Contact details only change the letterhead.
  const settingsKey = JSON.stringify([reportId, lang, tone, name.trim(), extra.trim()])
  const onGenerated = (text: string) => {
    setLetter(text)
    setGenKey(settingsKey)
  }
  const template = useMutation({ mutationFn: (r: NonNullable<typeof report>) => getCoverLetterTemplate(r, { language: lang, tone, name: name.trim(), extra }), onSuccess: onGenerated })
  const ai = useMutation({ mutationFn: (r: NonNullable<typeof report>) => aiCoverLetter(r, { language: lang, tone, name: name.trim() || 'Your name', extra }), onSuccess: onGenerated })
  const busy = template.isPending || ai.isPending
  const error = (ai.error ?? template.error) instanceof Error ? (ai.error ?? template.error)!.message : ''

  const header = <PageHeader eyebrow={t('nav.cover')} title="Cover letter" description="Drafts a letter from your matched skills and the job. Edit it on the page before you send it." />
  if (!report) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <NeedsReport />
      </div>
    )
  }

  const meta: LetterMeta = {
    name: name.trim(),
    contact: [email, phone, place].map((x) => x.trim()).filter(Boolean),
    date: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(today),
    recipient: [META_COPY[lang].team, report.job.company].filter((x) => x && x !== 'Company not specified'),
    subject: META_COPY[lang].subject(report.job.title),
  }
  const stale = !!letter && genKey !== settingsKey
  const words = letter.trim() ? letter.trim().split(/\s+/).length : 0
  const generate = () => (ready ? ai.mutate(report) : template.mutate(report))

  function download() {
    const head = [meta.name, meta.contact.join(' | '), '', meta.date, '', ...meta.recipient, '', meta.subject, ''].filter((l, i, a) => l || a[i - 1])
    const url = URL.createObjectURL(new Blob([[...head, letter].join('\n')], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `cover-letter-${report?.job.company || 'job'}.txt`.toLowerCase().replace(/\s+/g, '-')
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-8">
      {header}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {/* ---------- Settings ---------- */}
        <Card as="div" className="no-print lg:sticky lg:top-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              generate()
            }}
          >
            <Section title="Job">
              <ReportSelect id={ids.report} label="Write for" value={reportId} onChange={setReportId} reports={reports} />
              <div className="flex items-center justify-between gap-3 rounded-small bg-light px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{report.job.title}</span>
                  <span className="block truncate text-caption text-foggy">{report.job.company}</span>
                </span>
                <Badge tone={scoreTone(report.overall)}>{report.overall}% match</Badge>
              </div>
            </Section>

            <Section title="About you">
              <Field label="Your name" htmlFor={ids.name}>
                <input id={ids.name} name="name" autoComplete="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <Field label="Email" htmlFor={ids.email} optional>
                  <input id={ids.email} name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="Phone" htmlFor={ids.phone} optional>
                  <input id={ids.phone} name="phone" type="tel" autoComplete="tel" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
              </div>
              <Field label="Location" htmlFor={ids.place} optional hint="Shown in the letterhead only.">
                <input id={ids.place} name="location" autoComplete="address-level2" className={inputClass} placeholder="City, Country" value={place} onChange={(e) => setPlace(e.target.value)} />
              </Field>
            </Section>

            <Section title="Style">
              <fieldset>
                <legend className="mb-1.5 text-caption font-semibold">Tone</legend>
                <div className="grid grid-cols-2 gap-2">
                  {TONES.map((v) => (
                    <label key={v.id} className="cursor-pointer">
                      <input type="radio" name="tone" value={v.id} checked={tone === v.id} onChange={() => setTone(v.id)} className="peer sr-only" />
                      <span className="block rounded-small border border-border px-3 py-2 transition-[border-color,box-shadow] peer-checked:border-hof peer-checked:shadow-[0_0_0_1px_var(--color-hof)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 hover:border-[#b0b0b0]">
                        <span className="block font-medium">{v.label}</span>
                        <span className="block text-caption text-foggy">{v.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Letter language" htmlFor={ids.lang}>
                <Select id={ids.lang} name="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="A personal line" htmlFor={ids.extra} hint="Why this company? One sentence in your own words lands better than anything generated." optional>
                <textarea id={ids.extra} name="extra" rows={3} className={cx(inputClass, 'resize-y leading-5')} value={extra} onChange={(e) => setExtra(e.target.value)} />
              </Field>
            </Section>

            <Section title="Generate">
              <AiConsent />
              <p role="alert" className="text-caption text-danger empty:hidden">
                {error}
              </p>
              <div className="flex flex-col gap-2">
                {ready && (
                  <Button type="submit" disabled={busy} className="w-full">
                    <Sparkles size={16} aria-hidden="true" />
                    {ai.isPending ? 'Writing...' : letter ? 'Rewrite with AI' : 'Write with AI'}
                  </Button>
                )}
                <Button type={ready ? 'button' : 'submit'} variant={ready ? 'secondary' : 'primary'} disabled={busy} className="w-full" onClick={ready ? () => template.mutate(report) : undefined}>
                  <Wand2 size={16} aria-hidden="true" />
                  {template.isPending ? 'Drafting...' : letter ? 'Redraft from template' : 'Draft from template'}
                </Button>
              </div>
            </Section>
          </form>
        </Card>

        {/* ---------- Letter ---------- */}
        <section aria-labelledby="cl-out" className="order-first flex min-w-0 flex-col gap-3 lg:order-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 id="cl-out" className="font-semibold">
                Your letter
              </h2>
              {letter && (
                <span className="text-caption text-foggy tabular-nums">
                  {words} words · {Math.max(1, Math.round(words / 230))} min read
                </span>
              )}
            </div>
            {letter && (
              <div className="flex flex-wrap gap-2">
                <CopyButton text={letter} />
                <Button variant="secondary" size="sm" onClick={download}>
                  <Download size={14} aria-hidden="true" />
                  .txt
                </Button>
                <Button size="sm" onClick={() => window.print()}>
                  <FileDown size={14} aria-hidden="true" />
                  Download PDF
                </Button>
              </div>
            )}
          </div>

          {stale && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-white px-4 py-3">
              <p className="text-caption">Settings changed since this draft. Regenerate to apply them, or keep editing.</p>
              <Button size="sm" variant="secondary" onClick={generate} disabled={busy}>
                <RefreshCw size={13} aria-hidden="true" />
                Regenerate
              </Button>
            </div>
          )}

          <div className="rounded-card bg-light p-3 sm:p-6">
            <article className="letter mx-auto max-w-[46rem] rounded-small bg-white px-6 py-8 shadow-card sm:px-12 sm:py-12" aria-busy={busy}>
              <LetterHead meta={meta} />
              {busy ? (
                <div className="flex flex-col gap-3" aria-hidden="true">
                  {[92, 98, 85, 0, 96, 90, 94, 70, 0, 88, 60].map((w, i) => (w ? <span key={i} className="h-3 animate-pulse rounded-pill bg-light" style={{ width: `${w}%` }} /> : <span key={i} className="h-2" />))}
                </div>
              ) : letter ? (
                <AutoGrowTextarea id={ids.out} label="Cover letter text" value={letter} onChange={setLetter}>
                  <p className="no-print mb-3 flex items-center gap-1.5 text-caption text-foggy">
                    <PencilLine size={12} aria-hidden="true" />
                    Click anywhere in the letter to edit
                  </p>
                </AutoGrowTextarea>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-[#b0b0b0] px-6 py-12 text-center">
                  <p className="font-semibold">Ready when you are</p>
                  <p className="max-w-[40ch] text-caption text-foggy">The draft uses your matched skills for {report.job.title}. Your letterhead above updates as you fill in the settings.</p>
                  <Button onClick={generate} disabled={busy}>
                    {ready ? <Sparkles size={16} aria-hidden="true" /> : <Wand2 size={16} aria-hidden="true" />}
                    {ready ? 'Write with AI' : 'Draft my letter'}
                  </Button>
                </div>
              )}
            </article>
          </div>
        </section>
      </div>

      {letter && (
        <PrintPortal title={docTitle(name.trim() || undefined, report.job.company && report.job.company !== 'Company not specified' ? `Cover letter for ${report.job.company}` : 'Cover letter')}>
          <article className="letter">
            <LetterHead meta={meta} />
            <LetterBody text={letter} />
          </article>
        </PrintPortal>
      )}
    </div>
  )
}
