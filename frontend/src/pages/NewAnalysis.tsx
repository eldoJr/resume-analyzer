import { useMutation } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, ArrowRight, Check, FileText, FileUp, RefreshCw, Sparkles } from 'lucide-react'
import { useId, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { LoadingScreen } from '../components/LoadingScreen'
import { Badge, Button, Card, Field, PageHeader } from '../components/ui'
import { inputClass } from '../components/styles'
import { ALLOWED_EXTENSIONS, analyzeOnServer, MAX_UPLOAD_MB, uploadResume, validateFile } from '../lib/api'
import { cx } from '../lib/format'
import { useAccount } from '../lib/account'
import { useReports } from '../lib/reports'

type Step = 0 | 1 | 2
const STEPS = ['Resume', 'Target role', 'Review']

/** Analysis feels instant otherwise; a short minimum keeps the loading state readable. */
const MIN_ANALYSIS_MS = 2400

interface ResumeState {
  fileName: string
  text: string
  words: number
  pages: number | null
  needsOcr: boolean
}

function Stepper({ step, onSelect, canReach }: { step: Step; onSelect: (s: Step) => void; canReach: (s: Step) => boolean }) {
  return (
    <nav aria-label="Analysis steps">
      <ol className="flex items-center gap-2">
        {STEPS.map((label, i) => {
          const done = i < step
          const current = i === step
          return (
            <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
              <button
                type="button"
                disabled={!canReach(i as Step)}
                aria-current={current ? 'step' : undefined}
                onClick={() => onSelect(i as Step)}
                className="flex items-center gap-2 rounded-pill pr-2 disabled:cursor-not-allowed"
              >
                <span
                  className={cx(
                    'grid size-6 place-items-center rounded-pill border text-caption font-semibold transition-colors',
                    current && 'border-hof bg-hof text-white',
                    done && 'border-hof bg-white text-hof',
                    !current && !done && 'border-border text-foggy',
                  )}
                >
                  {done ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : i + 1}
                </span>
                <span className={cx('text-caption font-medium', current || done ? 'text-hof' : 'text-foggy')}>
                  {label}
                  {done && <span className="sr-only"> (completed)</span>}
                </span>
              </button>
              {i < STEPS.length - 1 && <span aria-hidden="true" className={cx('h-px flex-1', done ? 'bg-hof' : 'bg-border')} />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function ResumeStep({ resume, onResume, onNext }: { resume: ResumeState | null; onResume: (r: ResumeState | null) => void; onNext: () => void }) {
  const inputId = useId()
  const errorId = useId()
  const [dragging, setDragging] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)

  const upload = useMutation({
    mutationFn: (file: File) => uploadResume(file),
    onSuccess: (r, file) => onResume({ fileName: file.name, text: r.text, words: r.word_count, pages: r.pages, needsOcr: r.needs_ocr }),
  })
  const error = clientError ?? upload.error?.message ?? null

  function handle(file?: File) {
    if (!file) return
    const problem = validateFile(file)
    setClientError(problem)
    if (problem) return upload.reset()
    upload.mutate(file)
  }


  if (resume) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-4 rounded-card border border-border p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-small bg-light">
            <FileText size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{resume.fileName}</p>
            <p className="text-caption text-foggy">
              {resume.words.toLocaleString()} words{resume.pages ? ` · ${resume.pages} page${resume.pages > 1 ? 's' : ''}` : ''} · Text extracted
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onResume(null)}>
            <RefreshCw size={13} aria-hidden="true" />
            Replace
          </Button>
        </div>
        {resume.needsOcr && (
          <p role="note" className="flex gap-2 rounded-small bg-[#fdf1e6] p-3 text-caption text-warning">
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            Very little text was found. This may be a scanned PDF, so results could be incomplete. A text-based PDF or DOCX works best.
          </p>
        )}
        <div>
          <p className="mb-2 text-caption font-semibold">Extracted text</p>
          <pre tabIndex={0} aria-label="Extracted resume text" className="max-h-72 overflow-auto rounded-small bg-light p-4 font-sans text-caption leading-5 whitespace-pre-wrap">
            {resume.text || 'No text found.'}
          </pre>
          <p className="mt-2 text-caption text-foggy">Check that the text looks right. This is exactly what the analysis reads.</p>
        </div>
        <div className="flex justify-end">
          <Button onClick={onNext}>
            Continue
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          setDragging(false)
          handle(e.dataTransfer.files[0])
        }}
        className={cx(
          'relative grid place-items-center gap-4 rounded-card border border-dashed px-6 py-14 text-center transition-colors',
          dragging ? 'border-hof bg-light' : 'border-[#b0b0b0] hover:border-hof',
        )}
      >
        <span className="grid size-12 place-items-center rounded-pill bg-light">
          <FileUp size={20} aria-hidden="true" />
        </span>
        <div>
          <p className="text-body font-semibold">Drop your resume here</p>
          <p className="mt-1 text-caption text-foggy">PDF or DOCX, up to {MAX_UPLOAD_MB} MB</p>
        </div>
        <label htmlFor={inputId} className={cx('cursor-pointer', 'inline-flex h-10 items-center rounded-pill bg-hof px-4 font-medium text-white transition-transform hover:bg-black active:scale-[0.98]', 'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2')}>
          Choose file
          <input
            id={inputId}
            name="resume"
            type="file"
            className="sr-only"
            accept={ALLOWED_EXTENSIONS.join(',')}
            disabled={upload.isPending}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              handle(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {error && (
        <p id={errorId} role="alert" className="flex gap-2 rounded-small bg-[#fbeceb] p-3 text-caption text-danger">
          <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {upload.isPending && <LoadingScreen message="Reading your resume..." />}
    </div>
  )
}

function JobStep({ job, onJob, onBack, onNext }: { job: { title: string; company: string; description: string }; onJob: (j: typeof job) => void; onBack: () => void; onNext: () => void }) {
  const ids = { title: useId(), company: useId(), desc: useId() }
  const descRef = useRef<HTMLTextAreaElement>(null)
  const MIN = 120

  function submit(e: FormEvent) {
    e.preventDefault()
    const el = descRef.current!
    el.setCustomValidity(job.description.trim().length < MIN ? `Paste the full job description (at least ${MIN} characters).` : '')
    if (!(e.currentTarget as HTMLFormElement).reportValidity()) return
    onNext()
  }

  return (
    <form onSubmit={submit} noValidate={false} className="flex flex-col gap-6">

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title" htmlFor={ids.title}>
          <input id={ids.title} name="title" required autoComplete="off" className={inputClass} placeholder="e.g. Senior Full Stack Developer" value={job.title} onChange={(e) => onJob({ ...job, title: e.target.value })} />
        </Field>
        <Field label="Company" htmlFor={ids.company} optional>
          <input id={ids.company} name="company" autoComplete="organization" className={inputClass} placeholder="e.g. Lumen Health" value={job.company} onChange={(e) => onJob({ ...job, company: e.target.value })} />
        </Field>
      </div>
      <Field label="Job description" htmlFor={ids.desc} hint={`${job.description.trim().length.toLocaleString()} characters · Paste the full posting, including requirements and nice-to-haves.`}>
        <textarea
          ref={descRef}
          id={ids.desc}
          name="description"
          required
          rows={12}
          className={cx(inputClass, 'min-h-48 resize-y leading-5')}
          placeholder="Paste the job description here"
          value={job.description}
          onChange={(e) => {
            e.target.setCustomValidity('')
            onJob({ ...job, description: e.target.value })
          }}
        />
      </Field>
      <div className="flex justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back
        </Button>
        <Button type="submit">
          Continue
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </form>
  )
}

export function NewAnalysis() {
  const navigate = useNavigate()
  const { addReport } = useReports()
  const { user } = useAccount()
  const [save, setSave] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [runError, setRunError] = useState('')
  const [step, setStep] = useState<Step>(0)
  const [resume, setResume] = useState<ResumeState | null>(null)
  const [job, setJob] = useState({ title: '', company: '', description: '' })
  const [running, setRunning] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const jobReady = job.title.trim().length > 0 && job.description.trim().length >= 120
  const canReach = (s: Step) => s === 0 || (s === 1 && !!resume) || (s === 2 && !!resume && jobReady)

  function go(s: Step) {
    setStep(s)
    // Move focus to the step heading so keyboard and screen reader users land in the new content.
    requestAnimationFrame(() => headingRef.current?.focus())
  }

  async function run() {
    if (!resume) return
    setRunning(true)
    const started = Date.now()
    setRunError('')
    const input = { ...job, company: job.company || 'Company not specified' }
    let report
    try {
      report = await analyzeOnServer(resume.text, resume.fileName, input)
    } catch (err) {
      setRunning(false)
      setRunError(err instanceof Error ? err.message : 'The analysis failed. Please try again.')
      return
    }
    await new Promise((r) => setTimeout(r, Math.max(0, MIN_ANALYSIS_MS - (Date.now() - started))))
    try {
      await addReport(report, { save: save && !!user?.emailVerified })
    } catch (err) {
      // The report still opens for this session; tell the user it was not saved.
      await addReport(report)
      setSaveError(err instanceof Error ? err.message : 'The report could not be saved.')
    }
    navigate(`/reports/${report.id}`)
  }

  const titles = ['Add your resume', 'Describe the target role', 'Review and run']
  const descriptions = [
    'Upload the resume you want to assess. The text is extracted in memory and never stored.',
    'Paste the job description you are applying for. Requirements and nice-to-haves are detected automatically.',
    'Check the details below, then run the analysis.',
  ]

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHeader eyebrow="New analysis" title="Match your resume to a role" description="Three short steps. Results usually take a few seconds." />
      <Stepper step={step} onSelect={go} canReach={canReach} />

      <Card className="p-5 sm:p-8">
        <div className="mb-6">
          <h2 ref={headingRef} tabIndex={-1} className="text-body font-semibold focus:outline-none">
            {titles[step]}
          </h2>
          <p className="mt-1 text-caption text-foggy">{descriptions[step]}</p>
        </div>

        {step === 0 && <ResumeStep resume={resume} onResume={setResume} onNext={() => go(1)} />}
        {step === 1 && <JobStep job={job} onJob={setJob} onBack={() => go(0)} onNext={() => go(2)} />}
        {step === 2 && resume && (
          <div className="flex flex-col gap-6">
            <dl className="grid gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-2">
              {[
                ['Resume', resume.fileName, `${resume.words.toLocaleString()} words`, 0],
                ['Role', job.title, job.company || 'Company not specified', 1],
              ].map(([k, v, d, s]) => (
                <div key={k as string} className="flex items-start justify-between gap-3 bg-white p-4">
                  <div className="min-w-0">
                    <dt className="text-caption text-foggy">{k}</dt>
                    <dd className="mt-0.5 truncate font-medium">{v}</dd>
                    <dd className="text-caption text-foggy">{d}</dd>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => go(s as Step)}>
                    Edit
                  </Button>
                </div>
              ))}
            </dl>
            <div className="rounded-card bg-light p-4">
              <p className="text-caption font-semibold">What gets measured</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {['Skills 35%', 'Content similarity 25%', 'Experience 20%', 'Keywords 10%', 'Structure 10%'].map((w) => (
                  <li key={w}>
                    <Badge className="bg-white">{w}</Badge>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-caption text-foggy">The score estimates how well the document matches the job. It does not predict hiring decisions.</p>
            </div>
            {user ? (
              <label className="flex items-start gap-3 rounded-card border border-border p-4">
                <input type="checkbox" checked={save && user.emailVerified} disabled={!user.emailVerified} onChange={(e) => setSave(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-hof" />
                <span>
                  <span className="block font-medium">Save this report to my account</span>
                  <span className="block text-caption text-foggy">
                    {user.emailVerified ? (
                      'Stores the report and your resume text until you delete it. Left off, it exists only in this tab.'
                    ) : (
                      <>
                        Confirm your email first. <Link to="/account" className="underline">Resend the link</Link>.
                      </>
                    )}
                  </span>
                </span>
              </label>
            ) : (
              <p className="text-caption text-foggy">
                Reports stay in this tab only. <Link to="/account" className="underline">Sign in</Link> if you want to save them.
              </p>
            )}
            <p role="alert" className="text-caption text-danger empty:hidden">{runError || saveError}</p>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => go(1)}>
                <ArrowLeft size={16} aria-hidden="true" />
                Back
              </Button>
              <Button onClick={run} disabled={running}>
                <Sparkles size={16} aria-hidden="true" />
                Run analysis
              </Button>
            </div>
          </div>
        )}
      </Card>
      {running && <LoadingScreen message="Analyzing your resume against the role..." />}
    </div>
  )
}
