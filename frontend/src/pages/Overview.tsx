import { ArrowRight, ArrowUpRight, Plus, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ReportsTable } from '../components/ReportsTable'
import { Badge, ButtonLink, Card, CardHeader, PageHeader, ScoreRing } from '../components/ui'
import { priorityLabel, priorityTone, scoreTone } from '../components/styles'
import { scoreLabel } from '../lib/score'
import { formatRelative, greeting } from '../lib/format'
import { useAccount } from '../lib/account'
import { useReports } from '../lib/reports'

function Sparkline({ values }: { values: number[] }) {
  const w = 120
  const h = 36
  const min = Math.min(...values) - 4
  const max = Math.max(...values) + 4
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min)) * h])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const [lx, ly] = pts[pts.length - 1]
  return (
    <svg viewBox={`-2 -4 ${w + 4} ${h + 8}`} className="h-9 w-28" aria-hidden="true">
      <defs>
        <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-pink)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--color-pink)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d}L${w} ${h + 4}L0 ${h + 4}Z`} fill="url(#spark)" />
      <path d={d} fill="none" stroke="var(--color-pink)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.5" fill="var(--color-pink)" />
    </svg>
  )
}

function Stat({ label, value, detail, children }: { label: string; value: string; detail: string; children?: React.ReactNode }) {
  return (
    <Card as="div" className="flex items-end justify-between gap-4 p-5">
      <div>
        <p className="text-caption text-foggy">{label}</p>
        <p className="mt-1 text-heading-2 font-semibold tracking-tight tabular-nums">{value}</p>
        <p className="mt-1 text-caption text-foggy">{detail}</p>
      </div>
      {children}
    </Card>
  )
}

export function Overview() {
  const { reports } = useReports()
  const { user } = useAccount()
  const [today] = useState(() => new Date())
  const latest = reports[0]
  const avg = reports.length ? Math.round(reports.reduce((t, r) => t + r.overall, 0) / reports.length) : 0

  // Most common missing required skill across reports.
  const counts = new Map<string, number>()
  for (const r of reports) for (const s of r.skills.missing) if (s.importance === 'required') counts.set(s.name, (counts.get(s.name) ?? 0) + 1)
  const topGap = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]

  // Oldest to newest, so the sparkline reads left to right.
  const trend = [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((r) => r.overall)
  const delta = trend.length > 1 ? trend[trend.length - 1] - trend[0] : 0

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(today)}
        title={user ? `${greeting()}, ${user.name.split(' ')[0]}` : greeting()}
        description="Here is how your resume is performing against the roles you are targeting."
        actions={
          <ButtonLink to="/analyze">
            <Plus size={16} aria-hidden="true" />
            New analysis
          </ButtonLink>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Latest match score" value={latest ? `${latest.overall}` : '–'} detail={trend.length > 1 ? `${delta >= 0 ? '+' : ''}${delta} since first report` : 'Run another analysis to see a trend'}>
          {trend.length > 1 && <Sparkline values={trend} />}
        </Stat>
        <Stat label="Average across reports" value={`${avg}`} detail={`${reports.length} report${reports.length === 1 ? '' : 's'}`} />
        <Stat label="Most frequent gap" value={topGap?.[0] ?? 'None'} detail={topGap ? `Required in ${topGap[1]} of ${reports.length} roles` : 'No required skills missing'} />
        <Stat
          label="Resume structure"
          value={latest ? `${latest.breakdown.find((b) => b.key === 'structure')!.score}` : '–'}
          detail={latest ? `${latest.sections.filter((s) => s.present).length} of ${latest.sections.length} sections found` : ''}
        />
      </div>

      {!latest && (
        <Card as="div" className="grid place-items-center gap-3 p-10 text-center">
          <p className="text-body font-semibold">No analyses yet</p>
          <p className="max-w-[46ch] text-foggy">Upload your resume and paste a job description. Your score, gaps and next steps will show up here.</p>
          <ButtonLink to="/analyze">
            <Plus size={16} aria-hidden="true" />
            Run your first analysis
          </ButtonLink>
        </Card>
      )}
      {latest && (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3" aria-labelledby="latest-title">
            <CardHeader
              id="latest-title"
              title="Latest analysis"
              description={`${latest.job.title} · ${latest.job.company} · ${formatRelative(latest.createdAt)}`}
              action={
                <Link to={`/reports/${latest.id}`} className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold whitespace-nowrap underline-offset-4 hover:underline">
                  Open report <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              }
            />
            <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center">
              <ScoreRing value={latest.overall} label="Overall match score">
                <div>
                  <p className="text-heading-1 font-semibold tracking-tight tabular-nums">{latest.overall}</p>
                  <p className="text-caption text-foggy">of 100</p>
                </div>
              </ScoreRing>
              <div className="flex-1">
                <Badge tone={scoreTone(latest.overall)}>{scoreLabel(latest.overall)}</Badge>
                <ul className="mt-4 flex flex-col gap-3">
                  {latest.breakdown.map((b) => (
                    <li key={b.key} className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3">
                      <span className="truncate text-caption text-foggy">{b.label}</span>
                      <progress className="meter" value={b.score} max={100} aria-label={b.label} />
                      <span className="text-right text-caption font-semibold tabular-nums">{b.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-2" aria-labelledby="next-title">
            <CardHeader id="next-title" title="Top improvements" description="Highest-impact changes for your latest report." />
            <ol className="flex flex-col p-2">
              {latest.recommendations.slice(0, 3).map((r, i) => (
                <li key={r.id}>
                  <Link to={`/reports/${latest.id}?tab=actions`} className="group flex gap-3 rounded-small p-3 transition-colors hover:bg-light">
                    <span className="grid size-6 shrink-0 place-items-center rounded-pill border border-border text-caption font-semibold tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{r.title}</span>
                      <span className="mt-1 block">
                        <Badge tone={priorityTone[r.priority]}>{priorityLabel[r.priority]}</Badge>
                      </span>
                    </span>
                    <ArrowRight size={16} className="mt-1 shrink-0 text-foggy transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      <Card aria-labelledby="recent-title">
        <CardHeader
          id="recent-title"
          title="Recent reports"
          action={
            <Link to="/reports" className="text-caption font-semibold underline-offset-4 hover:underline">
              View all
            </Link>
          }
        />
        <div className="p-2 pt-3">
          <ReportsTable reports={reports.slice(0, 5)} caption="Recent reports" />
        </div>
      </Card>

      <Card as="div" className="flex flex-col items-start gap-4 bg-light p-6 sm:flex-row sm:items-center">
        <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-white text-pink">
          <TrendingUp size={18} aria-hidden="true" />
        </span>
        <div className="flex-1">
          <p className="font-semibold">Tailor before every application</p>
          <p className="text-caption text-foggy">Candidates who adjust their resume to each role cover more of what recruiters screen for.</p>
        </div>
        <ButtonLink to="/analyze" variant="secondary">
          Analyze a new role
        </ButtonLink>
      </Card>
    </div>
  )
}
