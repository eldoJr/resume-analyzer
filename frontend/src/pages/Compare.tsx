import { useId, useState } from 'react'
import { NeedsReport, ReportSelect } from '../components/Pickers'
import { Badge, Card, CardHeader, PageHeader, ScoreRing } from '../components/ui'
import { scoreTone } from '../components/styles'
import { cx } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { useReports } from '../lib/reports'
import type { Analysis } from '../lib/types'

function Delta({ a, b }: { a: number; b: number }) {
  const d = b - a
  return (
    <span className={cx('tabular-nums', d > 0 && 'text-success', d < 0 && 'text-danger', d === 0 && 'text-foggy')}>
      {d > 0 ? `+${d}` : d === 0 ? '0' : `−${Math.abs(d)}`}
      <span className="sr-only"> points from A to B</span>
    </span>
  )
}

function SkillList({ title, names, empty }: { title: string; names: string[]; empty: string }) {
  return (
    <div>
      <h3 className="text-caption font-semibold text-foggy">{title}</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">{names.length ? names.map((n) => <Badge key={n}>{n}</Badge>) : <p className="text-small text-foggy">{empty}</p>}</div>
    </div>
  )
}

function Side({ r, tag }: { r: Analysis; tag: string }) {
  return (
    <Card as="div" className="flex items-center gap-4 p-5">
      <ScoreRing value={r.overall} size="5.5rem" thickness="0.4rem" label={`${tag} overall score`}>
        <span className="text-heading-2 font-semibold tabular-nums">{r.overall}</span>
      </ScoreRing>
      <div className="min-w-0">
        <Badge tone={scoreTone(r.overall)}>{tag}</Badge>
        <p className="mt-1 truncate font-semibold">{r.job.title}</p>
        <p className="truncate text-small text-foggy">
          {r.job.company} · {r.resumeFileName}
        </p>
      </div>
    </Card>
  )
}

export function Compare() {
  const { t } = useI18n()
  const { reports } = useReports()
  const ids = { a: useId(), b: useId() }
  const [aId, setA] = useState(reports[1]?.id ?? reports[0]?.id ?? '')
  const [bId, setB] = useState(reports[0]?.id ?? '')
  const a = reports.find((r) => r.id === aId)
  const b = reports.find((r) => r.id === bId)

  const header = <PageHeader eyebrow={t('nav.compare')} title="Compare two analyses" description="See how two resume versions or two target roles differ, score by score and skill by skill." />
  if (reports.length < 2 || !a || !b) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <NeedsReport count={2} />
      </div>
    )
  }
  const aMatched = new Set(a.skills.matched.map((s) => s.name))
  const bMatched = new Set(b.skills.matched.map((s) => s.name))
  const onlyA = [...aMatched].filter((n) => !bMatched.has(n))
  const onlyB = [...bMatched].filter((n) => !aMatched.has(n))
  const both = [...aMatched].filter((n) => bMatched.has(n))

  return (
    <div className="flex flex-col gap-8">
      {header}
      <div className="grid gap-4 sm:grid-cols-2">
        <ReportSelect id={ids.a} label="Analysis A" value={aId} onChange={setA} reports={reports} />
        <ReportSelect id={ids.b} label="Analysis B" value={bId} onChange={setB} reports={reports} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Side r={a} tag="A" />
        <Side r={b} tag="B" />
      </div>
      <Card aria-labelledby="cmp-break">
        <CardHeader id="cmp-break" title="Score breakdown" description="Difference is B minus A." />
        <div className="overflow-x-auto p-5 pt-3">
          <table className="w-full text-left">
            <caption className="sr-only">Score components for analysis A and B</caption>
            <thead className="text-caption text-foggy">
              <tr>
                <th scope="col" className="py-2 font-medium">Component</th>
                <th scope="col" className="py-2 text-right font-medium">A</th>
                <th scope="col" className="py-2 text-right font-medium">B</th>
                <th scope="col" className="py-2 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {a.breakdown.map((row, i) => (
                <tr key={row.key}>
                  <th scope="row" className="py-3 font-medium">{row.label}</th>
                  <td className="py-3 text-right tabular-nums">{row.score}</td>
                  <td className="py-3 text-right tabular-nums">{b.breakdown[i].score}</td>
                  <td className="py-3 text-right"><Delta a={row.score} b={b.breakdown[i].score} /></td>
                </tr>
              ))}
              <tr className="font-semibold">
                <th scope="row" className="py-3">Overall</th>
                <td className="py-3 text-right tabular-nums">{a.overall}</td>
                <td className="py-3 text-right tabular-nums">{b.overall}</td>
                <td className="py-3 text-right"><Delta a={a.overall} b={b.overall} /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card aria-labelledby="cmp-skills">
        <CardHeader id="cmp-skills" title="Matched skills" description="Skills from each job found in the resume." />
        <div className="grid gap-6 p-5 md:grid-cols-3">
          <SkillList title="Only in A" names={onlyA} empty="Nothing unique." />
          <SkillList title="In both" names={both} empty="No overlap." />
          <SkillList title="Only in B" names={onlyB} empty="Nothing unique." />
        </div>
      </Card>
      <Card aria-labelledby="cmp-missing">
        <CardHeader id="cmp-missing" title="Still missing" />
        <div className="grid gap-6 p-5 md:grid-cols-2">
          <SkillList title="A" names={a.skills.missing.map((s) => s.name)} empty="No gaps." />
          <SkillList title="B" names={b.skills.missing.map((s) => s.name)} empty="No gaps." />
        </div>
      </Card>
    </div>
  )
}
