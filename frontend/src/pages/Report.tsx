import { ArrowLeft, Check, CheckCircle2, Copy, Download, Info, Plus, Quote, Trash2, XCircle } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { AchievementsCard, AdditionalSkillsCard, AtAGlance, ExperienceTab, KeywordsCard, MatchedSkillsCard, MissingSkillsCard } from '../components/ReportPanels'
import { ScoreBreakdown } from '../components/ScoreBreakdown'
import { PrintPortal } from '../components/print/PrintPortal'
import { docTitle } from '../components/print/printUtils'
import { ReportPrint } from '../components/print/ReportPrint'
import { Badge, Button, Card, CardHeader, PageHeader, ScoreRing, Tabs } from '../components/ui'
import { priorityLabel, priorityTone, scoreTone } from '../components/styles'
import { scoreLabel } from '../lib/score'
import { cx, formatDate } from '../lib/format'
import { useReports } from '../lib/reports'
import type { Analysis, Priority } from '../lib/types'
import { NotFound } from './NotFound'

const TAB_IDS = ['overview', 'skills', 'experience', 'actions', 'method', 'resume'] as const

function List({ items, icon, empty }: { items: string[]; icon: ReactNode; empty: string }) {
  if (!items.length) return <p className="text-caption text-foggy">{empty}</p>
  return (
    <ul className="flex flex-col gap-3">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5">
          <span className="mt-0.5 shrink-0">{icon}</span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

function OverviewTab({ r }: { r: Analysis }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card aria-labelledby="str">
        <CardHeader id="str" title="Strengths" description="What already works for this role." />
        <div className="p-5">
          <List items={r.strengths} icon={<CheckCircle2 size={16} className="text-success" aria-hidden="true" />} empty="No clear strengths detected yet." />
        </div>
      </Card>
      <Card aria-labelledby="gap">
        <CardHeader id="gap" title="Gaps" description="What a recruiter may find missing." />
        <div className="p-5">
          <List items={r.gaps} icon={<XCircle size={16} className="text-danger" aria-hidden="true" />} empty="No significant gaps detected." />
        </div>
      </Card>
      <Card className="lg:col-span-2" aria-labelledby="sec">
        <CardHeader id="sec" title="Resume sections" description="Sections recruiters and screening tools look for." />
        <ul className="grid gap-x-6 gap-y-1 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {r.sections.map((s) => (
            <li key={s.name} className="flex items-start gap-2 py-1.5">
              {s.present ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />}
              <span className="min-w-0">
                <span className={s.present ? '' : 'text-foggy'}>
                  {s.name}
                  {s.optional && <span className="text-caption text-foggy"> · optional</span>}
                </span>
                {s.present && s.evidence && <span className="block truncate text-caption text-foggy">“{s.evidence}”</span>}
                <span className="sr-only">{s.present ? 'found' : 'not found'}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-3 border-t border-border">
          {[
            ['Words', r.stats.words.toLocaleString()],
            ['Quantified points', String(r.stats.quantifiedBullets)],
            ['Dated experience', r.stats.yearsFound === null ? 'None found' : `~${r.stats.yearsFound} yrs`],
          ].map(([k, v]) => (
            <div key={k} className="border-l border-border p-5 first:border-l-0">
              <p className="text-caption text-foggy">{k}</p>
              <p className="mt-0.5 text-body font-semibold tabular-nums">{v}</p>
            </div>
          ))}
        </div>
      </Card>
      <AchievementsCard r={r} />
    </div>
  )
}

function SkillsTab({ r }: { r: Analysis }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <MatchedSkillsCard r={r} />
      <div className="flex flex-col gap-4">
        <MissingSkillsCard r={r} />
        <AdditionalSkillsCard r={r} />
      </div>
      <KeywordsCard r={r} />
    </div>
  )
}
function ActionsTab({ r }: { r: Analysis }) {
  const [done, setDone] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState<Priority | 'all'>('all')
  const items = r.recommendations.filter((x) => filter === 'all' || x.priority === filter)
  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Filter by impact</legend>
          {(['all', 'high', 'medium', 'low'] as const).map((p) => (
            <label key={p} className="cursor-pointer">
              <input type="radio" name="impact" value={p} checked={filter === p} onChange={() => setFilter(p)} className="peer sr-only" />
              <span className="inline-flex h-8 items-center rounded-pill border border-border px-3 text-caption font-medium transition-colors peer-checked:border-hof peer-checked:bg-hof peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 hover:border-hof">
                {p === 'all' ? `All ${r.recommendations.length}` : `${p[0].toUpperCase()}${p.slice(1)} ${r.recommendations.filter((x) => x.priority === p).length}`}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-caption text-foggy tabular-nums" aria-live="polite">
          {done.size} of {r.recommendations.length} done
        </p>
      </div>

      <Card as="div">
        <ul>
          {items.map((x) => {
            const isDone = done.has(x.id)
            return (
              <li key={x.id} className="flex gap-4 border-t border-border p-5 first:border-t-0">
                <input
                  type="checkbox"
                  id={`chk-${x.id}`}
                  checked={isDone}
                  onChange={() => toggle(x.id)}
                  className="mt-0.5 size-5 shrink-0 cursor-pointer rounded-[4px] accent-[#222222]"
                  aria-describedby={`det-${x.id}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`chk-${x.id}`} className={cx('cursor-pointer font-semibold transition-colors', isDone && 'text-foggy line-through')}>
                      {x.title}
                    </label>
                    <Badge tone={priorityTone[x.priority]}>{priorityLabel[x.priority]}</Badge>
                    <Badge>{x.area}</Badge>
                    {x.estimatedGain ? <Badge tone="success">about +{x.estimatedGain} pts</Badge> : null}
                  </div>
                  <p id={`det-${x.id}`} className={cx('mt-1.5 max-w-[70ch] text-foggy', isDone && 'opacity-60')}>
                    {x.detail}
                  </p>
                  {(x.jobQuote || x.resumeLine) && (
                    <dl className={cx('mt-3 flex max-w-[70ch] flex-col gap-2', isDone && 'opacity-60')}>
                      {x.jobQuote && (
                        <div className="flex gap-2 rounded-small bg-light p-3 text-small">
                          <Quote size={14} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
                          <div>
                            <dt className="text-caption font-semibold text-foggy">The job says</dt>
                            <dd>“{x.jobQuote}”</dd>
                          </div>
                        </div>
                      )}
                      {x.resumeLine && (
                        <div className="flex gap-2 rounded-small bg-light p-3 text-small">
                          <Quote size={14} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
                          <div>
                            <dt className="text-caption font-semibold text-foggy">Your resume says</dt>
                            <dd>“{x.resumeLine}”</dd>
                          </div>
                        </div>
                      )}
                    </dl>
                  )}
                </div>
              </li>
            )
          })}
          {!items.length && <li className="p-8 text-center text-foggy">No recommendations at this level.</li>}
        </ul>
      </Card>
      <p className="flex gap-1.5 text-caption text-foggy">
        <Info size={13} className="mt-px shrink-0" aria-hidden="true" />
        Suggestions only ask you to surface real experience. Never add skills or results you cannot back up in an interview.
      </p>
    </div>
  )
}

function MethodTab({ r }: { r: Analysis }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2" aria-labelledby="m-how">
        <CardHeader id="m-how" title="How the overall score is built" description="Five measures, each scored 0 to 100, combined by weight." />
        <table className="mt-3 w-full text-left">
          <caption className="sr-only">Weight and result of each measure</caption>
          <thead className="text-caption text-foggy">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">Measure</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Weight</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">Score</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">Points</th>
            </tr>
          </thead>
          <tbody>
            {r.breakdown.map((b) => (
              <tr key={b.key} className="border-t border-border align-top">
                <th scope="row" className="px-5 py-3 font-normal">
                  <span className="block font-medium">{b.label}</span>
                  {b.method && <span className="mt-0.5 block max-w-[62ch] text-caption text-foggy">{b.method}</span>}
                </th>
                <td className="px-2 py-3 text-right tabular-nums">{Math.round(b.weight * 100)}%</td>
                <td className="px-2 py-3 text-right tabular-nums">{b.score}</td>
                <td className="px-5 py-3 text-right font-semibold tabular-nums">{(b.points ?? Math.round(b.score * b.weight * 10) / 10).toFixed(1)}</td>
              </tr>
            ))}
            <tr className="border-t border-hof">
              <th scope="row" className="px-5 py-3 font-semibold">Overall</th>
              <td className="px-2 py-3 text-right tabular-nums">100%</td>
              <td className="px-2 py-3" />
              <td className="px-5 py-3 text-right text-body font-semibold tabular-nums">{r.overall}</td>
            </tr>
          </tbody>
        </table>
      </Card>
      <Card aria-labelledby="m-why">
        <CardHeader id="m-why" title="Why the weights are what they are" />
        <ul className="flex list-disc flex-col gap-2 p-5 pl-9">
          <li>Skills and experience carry 70% together, because they describe what you can do for this role.</li>
          <li>Layout carries only 5%. A well-formatted resume can move the overall score by 5 points at most, so it cannot make up for missing skills or experience.</li>
          <li>A skill only in a skills list earns 40% credit, and years in unrelated roles earn nothing. That stops a list of keywords from beating real work history.</li>
        </ul>
      </Card>
      <Card className="lg:col-span-2" aria-labelledby="m-scope">
        <CardHeader id="m-scope" title="What each measure does not tell you" description="A high number means the criteria were met, not that the resume is excellent." />
        <ul className="divide-y divide-border">
          {r.breakdown.map((b) => (
            <li key={b.key} className="px-5 py-3">
              <p className="font-medium">{b.label}</p>
              <p className="text-small text-foggy">{b.limits ?? 'Not recorded for reports saved before this was added.'}</p>
            </li>
          ))}
        </ul>
      </Card>
      <Card aria-labelledby="m-limits">
        <CardHeader id="m-limits" title="What this score is not" />
        <ul className="flex list-disc flex-col gap-2 p-5 pl-9">
          <li>It estimates how well the text of one resume matches the text of one job. It does not predict hiring decisions.</li>
          <li>The weights are judgement calls, checked so that clearly better matches score higher across test resumes. They have not been tested against hiring outcomes.</li>
          <li>Skills are found from a fixed dictionary, so a skill outside it is not counted either way.</li>
        </ul>
      </Card>
    </div>
  )
}
function ResumeTab({ r }: { r: Analysis }) {
  // Highlight matched skills in the original text.
  const parts = useMemo(() => {
    const names = r.skills.matched.map((s) => s.name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
    if (!names.length) return [r.resumeText]
    return r.resumeText.split(new RegExp(`(?<![\\w.#+])(${names.join('|')})(?![\\w#+])`, 'gi'))
  }, [r])
  const matchedLower = new Set(r.skills.matched.map((s) => s.name.toLowerCase()))
  return (
    <Card as="div">
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <p className="text-caption text-foggy">{r.resumeFileName}</p>
        <p className="flex items-center gap-1.5 text-caption text-foggy">
          <mark className="rounded-[3px] bg-[#fdecef] px-1 text-hof">Skill</mark> matched in job
        </p>
      </div>
      <pre tabIndex={0} aria-label="Resume text" className="max-h-[36rem] overflow-auto p-5 font-sans text-small leading-6 whitespace-pre-wrap">
        {parts.map((p, i) =>
          matchedLower.has(p.toLowerCase()) ? (
            <mark key={i} className="rounded-[3px] bg-[#fdecef] px-0.5 text-hof">
              {p}
            </mark>
          ) : (
            p
          ),
        )}
      </pre>
    </Card>
  )
}

export function Report() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { getReport, removeReport } = useReports()
  const [copied, setCopied] = useState(false)
  const r = getReport(id)

  if (!r) return <NotFound />

  const requested = params.get('tab')
  const tab = TAB_IDS.includes(requested as (typeof TAB_IDS)[number]) ? (requested as string) : 'overview'
  const setTab = (t: string) =>
    setParams(
      (p) => {
        p.set('tab', t)
        return p
      },
      { replace: true },
    )

  async function copySummary() {
    if (!r) return
    const text = [
      `ResumeIQ report: ${r.job.title} at ${r.job.company}`,
      `Overall match: ${r.overall}/100 (${scoreLabel(r.overall)})`,
      ...r.breakdown.map((b) => `- ${b.label}: ${b.score} (${Math.round(b.weight * 100)}% weight${b.points !== undefined ? `, ${b.points.toFixed(1)} points` : ''})`),
      '',
      'Top improvements:',
      ...r.recommendations.slice(0, 3).map((x) => `- ${x.title}`),
    ].join('\n')
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="no-print">
        <Link to="/reports" className="inline-flex items-center gap-1.5 text-caption font-medium text-foggy hover:text-hof">
          <ArrowLeft size={14} aria-hidden="true" />
          All reports
        </Link>
      </div>
      <PageHeader
        eyebrow={`Report · ${formatDate(r.createdAt)}`}
        title={r.job.title}
        description={`${r.job.company} · Analyzed against ${r.resumeFileName}`}
        actions={
          <>
            <Button variant="secondary" size="md" onClick={copySummary}>
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              <span aria-live="polite">{copied ? 'Copied' : 'Copy summary'}</span>
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <Download size={15} aria-hidden="true" />
              Export PDF
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Delete report"
              onClick={() => {
                if (confirm('Delete this report? This cannot be undone.')) {
                  removeReport(r.id)
                  navigate('/reports')
                }
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden" aria-labelledby="score-title">
        <div className="grid lg:grid-cols-[20rem_1fr]">
          <div className="flex flex-col items-center gap-4 border-b border-border bg-light/60 p-8 text-center lg:border-r lg:border-b-0">
            <h2 id="score-title" className="sr-only">
              Match score
            </h2>
            <ScoreRing value={r.overall} size="10.5rem" thickness="0.625rem" label="Overall match score">
              <div>
                <p className="text-display font-semibold tracking-tighter tabular-nums">{r.overall}</p>
                <p className="-mt-1 text-caption text-foggy">out of 100</p>
              </div>
            </ScoreRing>
            <Badge tone={scoreTone(r.overall)}>{scoreLabel(r.overall)}</Badge>
            <p className="max-w-[24ch] text-caption text-foggy">An estimate of how well this resume matches the job, not a hiring prediction.</p>
          </div>
          <ScoreBreakdown r={r} />
        </div>
      </Card>

      <AtAGlance r={r} onOpen={setTab} />

      <Tabs
        label="Report sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview', content: <OverviewTab r={r} /> },
          { id: 'skills', label: 'Skills & keywords', count: r.skills.matched.length + r.skills.missing.length, content: <SkillsTab r={r} /> },
          { id: 'experience', label: 'Experience', content: <ExperienceTab r={r} /> },
          { id: 'actions', label: 'Improvements', count: r.recommendations.length, content: <ActionsTab r={r} /> },
          { id: 'method', label: 'How it is scored', content: <MethodTab r={r} /> },
          { id: 'resume', label: 'Resume text', content: <ResumeTab r={r} /> },
        ]}
      />

      <div className="no-print flex flex-col items-center gap-3 rounded-card border border-border p-8 text-center">
        <p className="font-semibold">Updated your resume?</p>
        <p className="max-w-[48ch] text-caption text-foggy">Run the same role again to see how your changes moved the score.</p>
        <Link to="/analyze" className="mt-1 inline-flex h-10 items-center gap-2 rounded-pill bg-hof px-4 font-medium text-white transition-colors hover:bg-black">
          <Plus size={16} aria-hidden="true" />
          Analyze again
        </Link>
      </div>
      <PrintPortal title={docTitle(r.job.title, r.job.company, 'Match report')}>
        <ReportPrint r={r} />
      </PrintPortal>
    </div>
  )
}
