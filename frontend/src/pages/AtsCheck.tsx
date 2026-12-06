import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ChevronDown, ClipboardPaste, FileDown, FileText, FileUp, Lightbulb, RefreshCw, ScanSearch, XCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { AtsPrint } from '../components/print/AtsPrint'
import { PrintPortal } from '../components/print/PrintPortal'
import { atsVerdict, docTitle } from '../components/print/printUtils'
import { inputClass, scoreTone } from '../components/styles'
import { Badge, Button, Card, PageHeader, ScoreRing, Select } from '../components/ui'
import { ALLOWED_EXTENSIONS, checkAts, MAX_UPLOAD_MB, uploadResume, validateFile } from '../lib/api'
import { cx } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { useReports } from '../lib/reports'
import { docToText, EXAMPLE_DOC } from '../lib/resumeDoc'
import type { AtsCheck as Check, AtsResult, CheckStatus } from '../lib/types'

const ICON: Record<CheckStatus, typeof CheckCircle2> = { pass: CheckCircle2, warn: AlertTriangle, fail: XCircle }
const COLOR: Record<CheckStatus, string> = { pass: 'text-success', warn: 'text-warning', fail: 'text-danger' }
const WORD: Record<CheckStatus, string> = { pass: 'Passed', warn: 'Needs attention', fail: 'Failed' }
const TONE: Record<CheckStatus, 'success' | 'warning' | 'danger'> = { pass: 'success', warn: 'warning', fail: 'danger' }
const RANK: Record<CheckStatus, number> = { fail: 0, warn: 1, pass: 2 }

/** The ten server checks, grouped by the question they answer. Unknown ids fall into the second group. */
const GROUPS: { title: string; description: string; ids: string[] }[] = [
  { title: 'Can a parser read it?', description: 'Formatting that makes systems drop or scramble text.', ids: ['contact', 'headings', 'layout', 'symbols', 'caps', 'dates'] },
  { title: 'Does the content hold up?', description: 'What a recruiter sees once the text is extracted.', ids: ['bullets', 'metrics', 'length', 'links'] },
]
const PREVIEW: Record<string, string> = {
  contact: 'Contact details in the text',
  headings: 'Standard section headings',
  layout: 'Single-column layout',
  symbols: 'Plain characters',
  caps: 'No long all-caps lines',
  dates: 'Consistent date format',
  bullets: 'Bulleted achievements',
  metrics: 'Quantified results',
  length: 'Length',
  links: 'Profile link',
}

type Source = 'upload' | 'paste' | 'report'

function CheckRow({ c }: { c: Check }) {
  const Icon = ICON[c.status]
  return (
    <li className="flex gap-3 py-4 first:pt-0 last:pb-0">
      <Icon size={18} className={cx('mt-0.5 shrink-0', COLOR[c.status])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{c.label}</p>
          <Badge tone={TONE[c.status]}>{WORD[c.status]}</Badge>
        </div>
        <p className="mt-0.5 text-foggy">{c.detail}</p>
        {c.status !== 'pass' && c.fix && (
          <p className="mt-2 flex gap-2 rounded-small bg-light px-3 py-2 text-caption leading-5">
            <Lightbulb size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold">How to fix: </span>
              {c.fix}
            </span>
          </p>
        )}
      </div>
    </li>
  )
}

export function AtsCheck() {
  const { t } = useI18n()
  const { reports } = useReports()
  const ids = { text: useId(), file: useId(), src: useId(), filter: useId() }
  const [source, setSource] = useState<Source>(reports.length ? 'report' : 'upload')
  const [text, setText] = useState(reports[0]?.resumeText ?? '')
  const [label, setLabel] = useState(reports[0]?.resumeFileName ?? '')
  const [reportId, setReportId] = useState(reports[0]?.id ?? '')
  const [checkedText, setCheckedText] = useState('')
  const [dragging, setDragging] = useState(false)
  const [fileError, setFileError] = useState('')
  const [onlyIssues, setOnlyIssues] = useState(true)

  const check = useMutation({ mutationFn: (t: string) => checkAts(t), onSuccess: (_, t) => setCheckedText(t) })
  const upload = useMutation({
    mutationFn: uploadResume,
    onSuccess: (r, file) => {
      setText(r.text)
      setLabel(file.name)
      check.mutate(r.text)
    },
  })
  // Text loaded from the latest report: check it straight away rather than waiting for a click.
  const autoRan = useRef(false)
  useEffect(() => {
    if (autoRan.current || text.trim().length < 50) return
    autoRan.current = true
    check.mutate(text)
  }, [text, check])
  const result: AtsResult | undefined = check.data
  const stale = !!result && checkedText !== text
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const canRun = text.trim().length >= 50

  function load(newText: string, newLabel: string) {
    setText(newText)
    setLabel(newLabel)
    if (newText.trim().length >= 50) check.mutate(newText)
  }
  function onFile(file?: File) {
    if (!file) return
    const err = validateFile(file)
    setFileError(err ?? '')
    if (!err) upload.mutate(file)
  }

  const count = (s: CheckStatus) => result?.checks.filter((c) => c.status === s).length ?? 0
  const issues = count('warn') + count('fail')
  const grouped = GROUPS.map((g, gi) => ({
    ...g,
    checks: (result?.checks ?? [])
      .filter((c) => (gi === 0 ? g.ids.includes(c.id) : !GROUPS[0].ids.includes(c.id)))
      .sort((a, b) => RANK[a.status] - RANK[b.status])
      .filter((c) => !onlyIssues || issues === 0 || c.status !== 'pass'),
  }))
  const passedHidden = onlyIssues && issues > 0 ? (result?.checks ?? []).filter((c) => c.status === 'pass') : []
  const error = fileError || (upload.error instanceof Error ? upload.error.message : '') || (check.error instanceof Error ? check.error.message : '')

  const sources: { id: Source; label: string; icon: typeof FileUp; disabled?: boolean }[] = [
    { id: 'upload', label: 'Upload', icon: FileUp },
    { id: 'paste', label: 'Paste', icon: ClipboardPaste },
    { id: 'report', label: 'From a report', icon: FileText, disabled: !reports.length },
  ]

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t('nav.ats')}
        title="Will an ATS read your resume?"
        description="Ten checks for the formatting problems that make applicant tracking systems drop or scramble content."
        actions={
          result && !stale ? (
            <Button variant="secondary" onClick={() => window.print()}>
              <FileDown size={15} aria-hidden="true" />
              Download report
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* ---------- Input ---------- */}
        <Card aria-labelledby="ats-in" className="lg:sticky lg:top-6">
          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <div>
              <h2 id="ats-in" className="text-body font-semibold">
                Your resume
              </h2>
              <p className="mt-0.5 text-caption text-foggy">The check reads plain text, exactly as a parser extracts it from your file.</p>
            </div>

            <fieldset className="grid grid-cols-3 rounded-pill bg-light p-1">
              <legend className="sr-only">Resume source</legend>
              {sources.map(({ id, label: l, icon: Icon, disabled }) => (
                <label key={id} className={cx('cursor-pointer', disabled && 'cursor-not-allowed opacity-50')}>
                  <input type="radio" name="ats-source" value={id} checked={source === id} disabled={disabled} onChange={() => setSource(id)} className="peer sr-only" />
                  <span className="flex h-9 items-center justify-center gap-1.5 rounded-pill text-caption font-semibold text-foggy transition-colors peer-checked:bg-white peer-checked:text-hof peer-checked:shadow-[0_1px_3px_rgb(0_0_0/0.12)] peer-focus-visible:outline-2">
                    <Icon size={14} aria-hidden="true" />
                    {l}
                  </span>
                </label>
              ))}
            </fieldset>

            {source === 'upload' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e: DragEvent) => {
                  e.preventDefault()
                  setDragging(false)
                  onFile(e.dataTransfer.files[0])
                }}
              >
                <label
                  htmlFor={ids.file}
                  className={cx(
                    'flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed px-6 py-8 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
                    dragging ? 'border-hof bg-light' : 'border-[#b0b0b0] hover:border-hof hover:bg-light/60',
                  )}
                >
                  <input id={ids.file} type="file" accept={ALLOWED_EXTENSIONS.join(',')} className="sr-only" disabled={upload.isPending} onChange={(e) => {
                      onFile(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <span className="grid size-10 place-items-center rounded-pill bg-white shadow-[0_1px_3px_rgb(0_0_0/0.1)]">
                    {upload.isPending ? <RefreshCw size={17} className="animate-spin" aria-hidden="true" /> : <FileUp size={17} aria-hidden="true" />}
                  </span>
                  <span className="font-semibold">{upload.isPending ? 'Reading your file...' : 'Drop a resume or choose a file'}</span>
                  <span className="text-caption text-foggy">PDF or DOCX, up to {MAX_UPLOAD_MB} MB. The check runs as soon as it is read.</span>
                </label>
              </div>
            )}

            {source === 'report' && reports.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={ids.src} className="text-caption font-semibold">
                  Report
                </label>
                <Select
                  id={ids.src}
                  name="source"
                  value={reportId}
                  onChange={(e) => {
                    const r = reports.find((x) => x.id === e.target.value)
                    setReportId(e.target.value)
                    if (r) load(r.resumeText, r.resumeFileName)
                  }}
                >
                  {reports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.resumeFileName} · {r.job.title}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {source === 'paste' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-small bg-light px-3 py-2.5">
                <p className="text-caption text-foggy">Paste the text below, or try a sample resume.</p>
                <Button variant="secondary" size="sm" onClick={() => load(docToText(EXAMPLE_DOC, 'en'), 'Sample resume')}>
                  Use sample
                </Button>
              </div>
            )}

            <p role="alert" className="text-caption text-danger empty:hidden">
              {error}
            </p>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between">
                <label htmlFor={ids.text} className="text-caption font-semibold">
                  {source === 'paste' ? 'Resume text' : 'Extracted text'}
                </label>
                {label && source !== 'paste' && <span className="max-w-[60%] truncate text-caption text-foggy">{label}</span>}
              </div>
              <textarea
                id={ids.text}
                name="resume"
                rows={source === 'paste' ? 16 : 11}
                aria-describedby={`${ids.text}-meta`}
                placeholder={source === 'paste' ? 'Paste your resume text here' : 'Text appears here once your resume is read.'}
                className={cx(inputClass, 'resize-y font-mono text-caption leading-5')}
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  if (source === 'paste') setLabel('Pasted text')
                }}
              />
              <p id={`${ids.text}-meta`} className="text-caption text-foggy tabular-nums">
                {words.toLocaleString()} words · {text ? text.split('\n').length : 0} lines{!canRun && text ? ' · Add at least 50 characters to check' : ''}
              </p>
            </div>

            <Button onClick={() => check.mutate(text)} disabled={!canRun || check.isPending} className="w-full">
              <ScanSearch size={16} aria-hidden="true" />
              {check.isPending ? 'Checking...' : result ? 'Check again' : 'Run ATS check'}
            </Button>
          </div>
        </Card>

        {/* ---------- Results ---------- */}
        <section aria-labelledby="ats-res" aria-busy={check.isPending} className="flex flex-col gap-4">
          {!result ? (
            <Card as="div" className="p-5 sm:p-6">
              <h2 id="ats-res" className="text-body font-semibold">
                What gets checked
              </h2>
              <p className="mt-0.5 text-caption text-foggy">{check.isPending ? 'Running the checks...' : 'Results appear here as soon as your resume is read.'}</p>
              <div className="mt-6 flex flex-col gap-6">
                {GROUPS.map((g) => (
                  <div key={g.title}>
                    <p className="text-caption font-semibold">{g.title}</p>
                    <ul className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {g.ids.map((id) => (
                        <li key={id} className="flex items-center gap-2 text-foggy">
                          <span className={cx('size-4 shrink-0 rounded-pill border-2 border-border', check.isPending && 'animate-pulse bg-border')} aria-hidden="true" />
                          {PREVIEW[id]}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <>
              <Card as="div" className={cx('p-5 transition-opacity sm:p-6', (stale || check.isPending) && 'opacity-60')}>
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  <ScoreRing value={result.score} size="7.5rem" label="ATS readability score">
                    <div>
                      <p className="text-heading-1 font-semibold tabular-nums">{result.score}</p>
                      <p className="text-caption text-foggy">of 100</p>
                    </div>
                  </ScoreRing>
                  <div className="min-w-0 flex-1">
                    <Badge tone={scoreTone(result.score)}>{result.score >= 80 ? 'ATS friendly' : result.score >= 55 ? 'Mostly readable' : 'At risk'}</Badge>
                    <h2 id="ats-res" className="mt-2 text-heading-2 font-semibold tracking-tight">
                      {atsVerdict(result.score)}
                    </h2>
                    <dl className="mt-4 grid grid-cols-3 gap-2">
                      {(['pass', 'warn', 'fail'] as const).map((s) => (
                        <div key={s} className="rounded-small bg-light px-3 py-2">
                          <dt className="text-caption text-foggy">{s === 'pass' ? 'Passed' : s === 'warn' ? 'To improve' : 'Failed'}</dt>
                          <dd className={cx('text-body font-semibold tabular-nums', count(s) > 0 && s !== 'pass' && COLOR[s])}>{count(s)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </Card>

              {stale && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-white px-4 py-3">
                  <p className="text-caption">The text has changed since this check.</p>
                  <Button size="sm" variant="secondary" onClick={() => check.mutate(text)} disabled={!canRun || check.isPending}>
                    <RefreshCw size={13} aria-hidden="true" />
                    Re-run
                  </Button>
                </div>
              )}

              {issues > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-caption text-foggy">{onlyIssues ? `Showing ${issues} issue${issues > 1 ? 's' : ''}, most urgent first` : 'Showing all checks'}</p>
                  <label htmlFor={ids.filter} className="flex cursor-pointer items-center gap-2 text-caption font-medium">
                    <input id={ids.filter} type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} className="size-4 accent-hof" />
                    Issues only
                  </label>
                </div>
              )}

              {grouped
                .filter((g) => g.checks.length)
                .map((g) => (
                  <Card key={g.title} as="div" className="p-5 sm:p-6">
                    <h3 className="font-semibold">{g.title}</h3>
                    <p className="mt-0.5 mb-4 text-caption text-foggy">{g.description}</p>
                    <ul className="divide-y divide-border">
                      {g.checks.map((c) => (
                        <CheckRow key={c.id} c={c} />
                      ))}
                    </ul>
                  </Card>
                ))}

              {issues === 0 && <p className="text-center text-caption text-foggy">Every check passed. Your resume should parse cleanly.</p>}

              {passedHidden.length > 0 && (
                <details className="group rounded-card border border-border bg-white">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 size={17} className="text-success" aria-hidden="true" />
                      {passedHidden.length} checks passed
                    </span>
                    <ChevronDown size={16} className="text-foggy transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <ul className="flex flex-col gap-2 border-t border-border px-5 py-4">
                    {passedHidden.map((c) => (
                      <li key={c.id} className="flex gap-2">
                        <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
                        <span>
                          <span className="font-medium">{c.label}.</span> <span className="text-foggy">{c.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>
      </div>

      {result && !stale && (
        <PrintPortal title={docTitle(label || 'Resume', 'ATS check')}>
          <AtsPrint result={result} source={label || 'Resume'} />
        </PrintPortal>
      )}
    </div>
  )
}
