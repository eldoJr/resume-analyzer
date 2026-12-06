import { ArrowRight, Check, CheckCircle2, CircleDashed, Info, Quote, Search, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from '../lib/format'
import type { Analysis, ExperienceDetail, SkillMatch, WorkItem } from '../lib/types'
import { priorityLabel, priorityTone } from './styles'
import { Badge, Card, CardHeader } from './ui'

const byImportance = (a: SkillMatch, b: SkillMatch) => (a.importance === b.importance ? 0 : a.importance === 'required' ? -1 : 1)

// ---------- At a glance ----------
function Row({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid gap-1 px-5 py-4 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-caption font-semibold text-foggy">{label}</dt>
      <dd className="min-w-0">
        {children}
        {action && <div className="mt-2">{action}</div>}
      </dd>
    </div>
  )
}

function Chips({ names, tone = 'neutral', empty }: { names: string[]; tone?: 'neutral' | 'success' | 'danger'; empty: string }) {
  if (!names.length) return <p className="text-foggy">{empty}</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {names.map((n) => (
        <li key={n}>
          <Badge tone={tone}>{n}</Badge>
        </li>
      ))}
    </ul>
  )
}

/** The whole report in five lines: what matched, what is missing, where the proof is, why, and what to do. */
export function AtAGlance({ r, onOpen }: { r: Analysis; onOpen: (tab: string) => void }) {
  const matched = [...r.skills.matched].sort(byImportance)
  const used = matched.filter((s) => s.proof !== 'listed')
  const listed = matched.filter((s) => s.proof === 'listed')
  const missingRequired = r.skills.missing.filter((s) => s.importance === 'required')
  const proofs = used
    .map((s) => ({ s, e: s.evidence?.[0] }))
    .filter((x) => x.e)
    .slice(0, 3)
  // The measure that costs the most points: (100 - score) x weight.
  const drag = [...r.breakdown].sort((a, b) => (100 - b.score) * b.weight - (100 - a.score) * a.weight)[0]
  const lost = Math.round((100 - drag.score) * drag.weight * 10) / 10
  const why = drag.key === 'experience' && r.experience ? r.experience.reasons.slice(0, 2) : [drag.note]
  const top = r.recommendations.slice(0, 3)
  return (
    <Card aria-labelledby="glance">
      <CardHeader id="glance" title="At a glance" description="What ResumeIQ found, where it found it, and what to do next." />
      <dl className="divide-y divide-border">
        <Row label="Matching skills" action={listed.length ? <p className="text-caption text-foggy">{listed.map((s) => s.name).join(', ')} {listed.length === 1 ? 'is' : 'are'} only in a skills list, so they earn 40% credit.</p> : null}>
          <Chips names={matched.map((s) => s.name)} tone="success" empty="No skills from the job were found." />
        </Row>
        <Row
          label="Missing required skills"
          action={
            missingRequired.length ? (
              <button type="button" onClick={() => onOpen('skills')} className="inline-flex items-center gap-1 text-caption font-semibold underline-offset-4 hover:underline">
                See what was searched and the closest text <ArrowRight size={12} aria-hidden="true" />
              </button>
            ) : null
          }
        >
          <Chips names={missingRequired.map((s) => s.name)} tone="danger" empty="None. Every required skill was found." />
        </Row>
        <Row label="Evidence found">
          {proofs.length ? (
            <ul className="flex flex-col gap-1.5">
              {proofs.map(({ s, e }) => (
                <li key={s.name} className="flex gap-2 text-small">
                  <Quote size={13} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">{s.name}</span> <span className="text-foggy">in {e!.section}{e!.entry ? ` › ${e!.entry}` : ''}:</span> “{e!.line}”
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-foggy">No skill from the job was shown being used in a role or project.</p>
          )}
        </Row>
        <Row
          label="Explanation"
          action={
            <button type="button" onClick={() => onOpen(drag.key === 'experience' ? 'experience' : 'method')} className="inline-flex items-center gap-1 text-caption font-semibold underline-offset-4 hover:underline">
              {drag.key === 'experience' ? 'See how experience was read' : 'See how it is scored'} <ArrowRight size={12} aria-hidden="true" />
            </button>
          }
        >
          <p>
            <span className="font-semibold">{drag.label} ({drag.score})</span> costs the most: <span className="tabular-nums">{lost}</span> of its {Math.round(drag.weight * 100)} possible points are lost.
          </p>
          <ul className="mt-1.5 list-disc pl-5 text-small text-foggy">
            {why.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Row>
        <Row label="Recommendation" action={<button type="button" onClick={() => onOpen('actions')} className="inline-flex items-center gap-1 text-caption font-semibold underline-offset-4 hover:underline">All {r.recommendations.length} improvements <ArrowRight size={12} aria-hidden="true" /></button>}>
          {top.length ? (
            <ol className="flex flex-col gap-1.5">
              {top.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{x.title}</span>
                  <Badge tone={priorityTone[x.priority]}>{priorityLabel[x.priority]}</Badge>
                  {x.estimatedGain ? <span className="text-caption text-success">about +{x.estimatedGain} pts</span> : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-foggy">No recommendations. Nothing obvious to improve.</p>
          )}
          <p className="mt-2 text-caption text-foggy">Only add what is true. Each suggestion is about showing real experience more clearly.</p>
        </Row>
      </dl>
    </Card>
  )
}

// ---------- Skills ----------
function ProofBadge({ s }: { s: SkillMatch }) {
  if (s.proof === 'demonstrated') {
    return (
      <Badge tone="success">
        <Check size={12} aria-hidden="true" />
        {s.impliedBy ? `Implied by ${s.impliedBy}` : 'Used in your work'}
      </Badge>
    )
  }
  return (
    <Badge tone="warning">
      <CircleDashed size={12} aria-hidden="true" />
      Only in a skills list
    </Badge>
  )
}

const Importance = ({ s }: { s: SkillMatch }) => <span className="text-caption text-foggy">{s.importance === 'required' ? 'Required' : 'Nice to have'}</span>

export function MatchedSkillsCard({ r }: { r: Analysis }) {
  const total = r.skills.matched.length + r.skills.missing.length
  const used = r.skills.matched.filter((s) => s.proof === 'demonstrated').length
  return (
    <Card aria-labelledby="sk-matched">
      <CardHeader id="sk-matched" title="Skills you match" description={`${r.skills.matched.length} of ${total} skills from the job. ${used} are used in your work, ${r.skills.matched.length - used} only listed.`} />
      {r.skills.matched.length ? (
        <ul className="divide-y divide-border">
          {[...r.skills.matched].sort(byImportance).map((s) => (
            <li key={s.name} className="flex flex-col gap-1.5 px-5 py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{s.name}</span>
                <Importance s={s} />
                {s.proof && <ProofBadge s={s} />}
                {s.points != null && s.possible != null && (
                  <span className="ml-auto text-caption text-foggy tabular-nums">
                    {s.points} / {s.possible} pts
                  </span>
                )}
              </div>
              {s.explanation && <p className="text-small">{s.explanation}</p>}
              {s.evidence?.map((e, i) => (
                <p key={i} className="flex gap-2 text-small text-foggy">
                  <Quote size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    “{e.line}”{' '}
                    <span className="whitespace-nowrap text-caption">
                      · {e.section}
                      {e.entry ? ` › ${e.entry}` : ''}
                    </span>
                  </span>
                </p>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-5 text-foggy">No skills from the job were found in your resume.</p>
      )}
    </Card>
  )
}

function MissingSkill({ s }: { s: SkillMatch }) {
  const near = s.nearMatches ?? []
  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{s.name}</span>
        <Importance s={s} />
        {s.possible != null && <span className="ml-auto text-caption text-foggy tabular-nums">0 / {s.possible} pts</span>}
      </div>
      {near.length > 0 ? (
        <div className="rounded-small bg-[#fdf1e6] p-3 text-small">
          <p className="font-medium text-warning">Possibly written differently</p>
          {near.map((n, i) => (
            <p key={i} className="mt-1 flex gap-2">
              <Search size={13} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
              <span>
                “{n.line}” <span className="text-caption text-foggy">· {n.section} · {n.why}</span>
              </span>
            </p>
          ))}
          <p className="mt-1.5 text-caption text-foggy">If this is the same skill, name “{s.name}” in the bullet so it is counted.</p>
        </div>
      ) : (
        <p className="text-small text-foggy">Not found, and nothing close to it in your text. This looks genuinely missing.</p>
      )}
      {s.relatedShown && s.relatedShown.length > 0 && <p className="text-small text-foggy">Related skills you do show: {s.relatedShown.join(', ')}.</p>}
      {s.searched && s.searched.length > 0 && (
        <details>
          <summary className="cursor-pointer text-caption font-medium underline-offset-4 hover:underline">What was searched for</summary>
          <p className="mt-1 text-caption text-foggy">{s.searched.join(', ')}. Matching ignores capitalization except for names that are also everyday words (Go, Excel, Express, Spring), which need their usual capital letter or a distinctive spelling such as “Express.js”.</p>
        </details>
      )}
    </li>
  )
}

export function MissingSkillsCard({ r }: { r: Analysis }) {
  const missing = [...r.skills.missing].sort(byImportance)
  return (
    <Card aria-labelledby="sk-missing">
      <CardHeader id="sk-missing" title="Skills not found" description={`${missing.length} from the job were not found in your resume. Check the closest text before treating one as a real gap.`} />
      {missing.length ? <ul className="divide-y divide-border">{missing.map((s) => <MissingSkill key={s.name} s={s} />)}</ul> : <p className="p-5 text-foggy">Every skill in the job appears in your resume.</p>}
    </Card>
  )
}

export function AdditionalSkillsCard({ r }: { r: Analysis }) {
  if (!r.skills.additional.length) return null
  return (
    <Card aria-labelledby="sk-extra">
      <CardHeader id="sk-extra" title="Also on your resume" description="Skills the job does not ask for. They do not change the score." />
      <ul className="flex flex-wrap gap-2 p-5">
        {r.skills.additional.map((s) => (
          <li key={s}>
            <Badge>{s}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  )
}

// ---------- Keywords ----------
export function KeywordsCard({ r }: { r: Analysis }) {
  const covered = r.keywords.filter((k) => k.resumeCount > 0).length
  const weak = r.keywords.filter((k) => k.lowSignal).length
  return (
    <Card className="lg:col-span-2" aria-labelledby="kw">
      <CardHeader id="kw" title="Keyword coverage" description={`${covered} of ${r.keywords.length} key terms from the job appear in your resume.`} />
      <div className="mx-5 mt-4 flex gap-2 rounded-small bg-light p-3 text-small">
        <Info size={15} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
        <p>
          These are the job's most frequent words <strong>other than skills</strong>. Skills such as REST APIs, Express or Django are checked above, under Skills, and never counted here.
          {weak > 0 && ` ${weak} of these ${r.keywords.length} words appear only once in the job, which is a weak signal.`}
        </p>
      </div>
      <table className="mt-3 w-full text-left">
        <caption className="sr-only">Key terms from the job description, how often they appear, and where in your resume</caption>
        <thead className="text-caption text-foggy">
          <tr>
            <th scope="col" className="px-5 py-2 font-medium">Term</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">In job</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">In resume</th>
            <th scope="col" className="hidden px-5 py-2 font-medium sm:table-cell">Where it was found, or what was searched</th>
          </tr>
        </thead>
        <tbody>
          {r.keywords.map((k) => (
            <tr key={k.term} className="border-t border-border align-top">
              <th scope="row" className="px-5 py-2 font-normal">
                {k.term}
                {k.lowSignal && <span className="ml-2 text-caption text-foggy">weak signal</span>}
              </th>
              <td className="px-2 py-2 text-right text-caption text-foggy tabular-nums">{k.jobCount}</td>
              <td className="px-2 py-2 text-right tabular-nums">{k.resumeCount ? <span className="font-semibold">{k.resumeCount}</span> : <span className="text-danger" aria-label="Not found">0</span>}</td>
              <td className="hidden px-5 py-2 text-caption text-foggy sm:table-cell">{k.evidence ? `“${k.evidence}”` : k.searched ? `searched for “${k.searched}” (any word form)` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

// ---------- Experience ----------
const STATUS: Record<'demonstrated' | 'listed' | 'missing', { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  demonstrated: { label: 'Used in your work', tone: 'success' },
  listed: { label: 'Only listed', tone: 'warning' },
  missing: { label: 'Not found', tone: 'danger' },
}

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="p-4">
      <dt className="text-caption text-foggy">{label}</dt>
      <dd className="mt-0.5 text-body font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-caption text-foggy">{hint}</dd>}
    </div>
  )
}

const KIND_TONE: Record<WorkItem['kind'], 'brand' | 'success' | 'neutral'> = { professional: 'brand', internship: 'brand', project: 'neutral', volunteering: 'neutral' }

export function ExperienceTab({ r }: { r: Analysis }) {
  const ex: ExperienceDetail | null | undefined = r.experience
  const score = r.breakdown.find((b) => b.key === 'experience')
  if (!ex) {
    return (
      <Card as="div" className="p-8 text-center text-foggy">
        This report was saved before experience details were available. Run the analysis again to see them.
      </Card>
    )
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2" aria-labelledby="ex-why">
        <CardHeader id="ex-why" title={`Experience relevance: ${score?.score ?? '–'} out of 100`} description="The reasons behind this score, in order of how much they matter." />
        <ul className="flex flex-col gap-3 p-5">
          {ex.reasons.map((t) => (
            <li key={t} className="flex gap-2.5">
              <Info size={16} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 divide-x divide-y divide-border border-t border-border sm:grid-cols-4 sm:divide-y-0">
          <Fact label="Relevance" value={`${ex.relevance}%`} hint="required skills used in your work" />
          <Fact label="Dated years" value={ex.yearsFound === null ? 'None found' : ex.yearsFound} hint="all roles, overlaps counted once" />
          <Fact label="In relevant roles" value={ex.yearsRelevant === null ? '–' : ex.yearsRelevant} hint={ex.yearsAsked ? `${ex.yearsAsked}+ asked` : 'no years asked'} />
          <Fact label="Years factor" value={`${ex.yearsFactor}%`} hint="relevant years / years asked" />
        </dl>
        <p className="border-t border-border px-5 py-3 text-caption text-foggy">
          Score = relevance × (50% + 50% × years factor) = {ex.relevance}% × (50% + 50% × {ex.yearsFactor}%).
        </p>
      </Card>

      {ex.workItems && (
        <Card className="lg:col-span-2" aria-labelledby="ex-items">
          <CardHeader id="ex-items" title="What we read as your experience" description="Each role, internship and project found, and what it contributed." />
          {ex.workItems.length ? (
            <ul className="divide-y divide-border">
              {ex.workItems.map((w, i) => (
                <li key={`${w.title}-${i}`} className="flex flex-col gap-1.5 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Badge tone={KIND_TONE[w.kind]}>{w.label}</Badge>
                    <span className="font-medium">{w.title}</span>
                  </div>
                  <p className="text-small text-foggy">
                    {w.dates ? `${w.dates}${w.years ? ` · ${w.years} yrs` : ''}` : 'No dates'} · counts toward {w.counts}
                  </p>
                  <p className="text-small">
                    {w.skills.length ? (
                      <>
                        Skills from this job used here: <span className="font-medium">{w.skills.join(', ')}</span>
                      </>
                    ) : (
                      <span className="text-foggy">No skills from this job named here{w.dates ? ', so its years are not counted' : ''}.</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-foggy">No roles or projects could be separated out. Put each role on its own line with its dates, followed by bullets.</p>
          )}
          {ex.policy && (
            <ul className="list-disc space-y-1 border-t border-border px-5 py-4 pl-9 text-caption text-foggy">
              {ex.policy.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card aria-labelledby="ex-req">
        <CardHeader id="ex-req" title="Required skills in your work" description="Only skills used in a role or project count fully." />
        {ex.requiredSkills.length ? (
          <ul className="divide-y divide-border">
            {ex.requiredSkills.map((s) => (
              <li key={s.name} className="flex flex-col gap-1 px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{s.name}</span>
                  <Badge tone={STATUS[s.status].tone}>
                    {s.status === 'demonstrated' ? <CheckCircle2 size={12} aria-hidden="true" /> : s.status === 'listed' ? <CircleDashed size={12} aria-hidden="true" /> : <XCircle size={12} aria-hidden="true" />}
                    {STATUS[s.status].label}
                  </Badge>
                </div>
                {s.shownIn && s.shownIn.length > 0 && <p className="text-caption text-foggy">{s.shownIn.join(' · ')}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-foggy">The job description lists no recognisable required skills.</p>
        )}
      </Card>

      <Card aria-labelledby="ex-dates">
        <CardHeader id="ex-dates" title="Dated roles we found" description="A role counts toward the years factor only if its own lines use a skill from the job." />
        {ex.ranges.length ? (
          <ul className="divide-y divide-border">
            {ex.ranges.map((g) => (
              <li key={g.text} className="flex items-center justify-between gap-3 px-5 py-3">
                <span>
                  {g.text} <span className="text-caption text-foggy tabular-nums">· {g.years} yrs</span>
                </span>
                <Badge tone={g.relevant ? 'success' : 'neutral'}>{g.relevant ? 'Counts' : 'Not related'}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-foggy">No date ranges were found. Write dates like “Mar 2021 – Present” so experience can be counted.</p>
        )}
      </Card>
    </div>
  )
}

// ---------- Achievements ----------
export function AchievementsCard({ r }: { r: Analysis }) {
  const yes = r.quantifiedLines ?? []
  const no = r.unquantifiedLines ?? []
  if (!yes.length && !no.length) return null
  const line = (t: string, ok: boolean) => (
    <li key={t} className="flex gap-2.5 py-1.5">
      {ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-foggy" aria-hidden="true" />}
      <span className={cx(!ok && 'text-foggy')}>
        {t}
        <span className="sr-only">{ok ? ' (states a number)' : ' (no number)'}</span>
      </span>
    </li>
  )
  return (
    <Card className="lg:col-span-2" aria-labelledby="ach">
      <CardHeader id="ach" title="Achievements with numbers" description={`${yes.length} bullets state a quantity. The structure score gives full credit at 4.`} />
      <ul className="p-5">
        {yes.map((t) => line(t, true))}
        {no.map((t) => line(t, false))}
      </ul>
    </Card>
  )
}
