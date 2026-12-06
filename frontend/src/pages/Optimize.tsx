import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { AiConsent } from '../components/AiConsent'
import { CopyButton } from '../components/CopyButton'
import { NeedsReport, ReportSelect } from '../components/Pickers'
import { Badge, Button, Card, CardHeader, PageHeader } from '../components/ui'
import { useAi } from '../lib/ai'
import { aiTailor, type AiTailor } from '../lib/aiApi'
import { useI18n } from '../lib/i18n'
import { useReports } from '../lib/reports'
import { getTailorPlan } from '../lib/api'

export function Optimize() {
  const { t } = useI18n()
  const { reports } = useReports()
  const navigate = useNavigate()
  const selectId = useId()
  const [id, setId] = useState(reports[0]?.id ?? '')
  const report = reports.find((r) => r.id === id)
  const { ready } = useAi()
  const [aiResult, setAiResult] = useState<{ id: string; data: AiTailor } | null>(null)
  const run = useMutation({ mutationFn: aiTailor, onSuccess: (data, r) => setAiResult({ id: r.id, data }) })
  const ai = aiResult?.id === id ? aiResult.data : null
  const planQuery = useQuery({ queryKey: ['plan', report?.id], queryFn: () => getTailorPlan(report!), enabled: !!report, staleTime: Infinity })
  const plan = planQuery.data

  const header = <PageHeader eyebrow={t('nav.optimize')} title="Tailor your resume to one job" description="Suggestions built from the gaps in a specific analysis. Add only what is true for you." />
  if (!report) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <NeedsReport />
      </div>
    )
  }
  if (!plan) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <ReportSelect id={selectId} label="Target job" value={id} onChange={setId} reports={reports} />
        <p role={planQuery.isError ? 'alert' : 'status'} className={planQuery.isError ? 'text-danger' : 'text-foggy'}>
          {planQuery.isError ? (planQuery.error instanceof Error ? planQuery.error.message : 'Suggestions could not be loaded.') : 'Preparing suggestions...'}
        </p>
      </div>
    )
  }

  const summary = ai?.summary || plan.summary
  const bullets = ai?.bullets.length ? ai.bullets : plan.bullets

  return (
    <div className="flex flex-col gap-8">
      {header}
      <ReportSelect id={selectId} label="Target job" value={id} onChange={setId} reports={reports} hint={`Current match: ${report.overall}%.`} />
      <div className="flex flex-col gap-3">
        <AiConsent />
        {ready && (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => run.mutate(report)} disabled={run.isPending}>
              <Sparkles size={16} aria-hidden="true" />
              {run.isPending ? 'Writing...' : ai ? 'Rewrite again' : 'Improve with AI'}
            </Button>
            {ai && <Badge tone="brand">AI draft</Badge>}
          </div>
        )}
        <p role="alert" className="text-caption text-danger empty:hidden">
          {run.error instanceof Error ? run.error.message : ''}
        </p>
        {ai && ai.droppedForInventedNumbers > 0 && (
          <p className="text-caption text-foggy">{ai.droppedForInventedNumbers} AI suggestion(s) were removed because they added figures your resume does not contain.</p>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card aria-labelledby="op-sum" className="lg:col-span-2">
          <CardHeader id="op-sum" title="Tailored summary" description="Draft opening that mirrors the role and uses skills you already show." action={<CopyButton text={summary} />} />
          <p className="p-5 text-body">{summary}</p>
        </Card>
        <Card aria-labelledby="op-skills">
          <CardHeader id="op-skills" title="Skills the job asks for" description="Not found in your resume." />
          <div className="flex flex-col gap-3 p-5">
            {plan.addSkills.length ? (
              <ul className="flex flex-wrap gap-2">
                {plan.addSkills.map((s) => (
                  <li key={s.name}>
                    <Badge tone={s.importance === 'required' ? 'danger' : 'neutral'}>
                      {s.name} · {s.importance}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-foggy">Every detected skill is already covered.</p>
            )}
            <p className="text-caption text-foggy">Add a skill only if you have used it. List it in Skills and show it in a bullet.</p>
          </div>
        </Card>
        <Card aria-labelledby="op-kw">
          <CardHeader id="op-kw" title="Terms to work in" description="Frequent in the job text, absent from your resume." />
          <div className="flex flex-wrap gap-2 p-5">
            {plan.keywordGaps.length ? plan.keywordGaps.map((k) => <Badge key={k}>{k}</Badge>) : <p className="text-foggy">Your wording already covers the key terms.</p>}
          </div>
        </Card>
        {ai && ai.tips.length > 0 && (
          <Card aria-labelledby="op-tips" className="lg:col-span-2">
            <CardHeader id="op-tips" title="AI tips" />
            <ul className="list-disc space-y-1 p-5 pl-9">
              {ai.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Card>
        )}
        <Card aria-labelledby="op-bul" className="lg:col-span-2">
          <CardHeader id="op-bul" title="Bullets to strengthen" description="Weak openers and bullets without a result." />
          <ul className="divide-y divide-border">
            {bullets.length ? (
              bullets.map((b) => (
                <li key={b.original} className="grid gap-3 p-5 md:grid-cols-2">
                  <div>
                    <p className="text-caption font-semibold text-foggy">Before</p>
                    <p className="mt-1">{b.original}</p>
                  </div>
                  <div>
                    <p className="text-caption font-semibold text-success">After</p>
                    <p className="mt-1">{b.suggestion}</p>
                  </div>
                </li>
              ))
            ) : (
              <li className="p-5 text-foggy">Your bullets already open with strong verbs and include results.</li>
            )}
          </ul>
        </Card>
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => navigate('/cover-letter', { state: { reportId: id } })}>
          Write a cover letter for this job
        </Button>
        <Button onClick={() => navigate('/builder', { state: { summary, skills: plan.addSkills.map((s) => s.name) } })}>
          Apply summary in the builder
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
