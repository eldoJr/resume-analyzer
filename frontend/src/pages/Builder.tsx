import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Eye, FileDown, GraduationCap, Lock, PencilLine, Plus, RotateCcw, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useId, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { AiConsent } from '../components/AiConsent'
import { RoleEditor } from '../components/builder/RoleEditor'
import { SkillsInput } from '../components/builder/SkillsInput'
import { TemplatePicker } from '../components/builder/TemplatePicker'
import { CopyButton } from '../components/CopyButton'
import { PrintPortal } from '../components/print/PrintPortal'
import { docTitle } from '../components/print/printUtils'
import { ResumeDocView } from '../components/ResumeDocView'
import { inputClass } from '../components/styles'
import { Badge, Button, Field, PageHeader, Select, Tabs } from '../components/ui'
import { useAccount } from '../lib/account'
import { useAi } from '../lib/ai'
import { aiBullets, aiSummary } from '../lib/aiApi'
import { checkAts, strengthenBullets, suggestSummaryText } from '../lib/api'
import { cx } from '../lib/format'
import { LANGS, useI18n, type Lang } from '../lib/i18n'
import {
  completion,
  docToText,
  EMPTY_DOC,
  EXAMPLE_DOC,
  isEmptyDoc,
  splitSkills,
  TEMPLATES,
  uid,
  type EducationItem,
  type ExperienceItem,
  type ResumeDoc,
  type TemplateDef,
} from '../lib/resumeDoc'
import { useDebounced } from '../lib/useDebounced'

type SectionId = 'basics' | 'summary' | 'experience' | 'education' | 'skills' | 'design'
const ORDER: SectionId[] = ['basics', 'summary', 'experience', 'education', 'skills', 'design']
const LABELS: Record<SectionId, string> = { basics: 'Basics', summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills', design: 'Design' }
const SUMMARY_RANGE = [200, 450] as const

function initialDoc(state: { summary?: string; skills?: string[] } | null): ResumeDoc {
  const doc = structuredClone(EMPTY_DOC)
  if (state?.summary) doc.summary = state.summary
  if (state?.skills?.length) doc.skills = [...new Set([...splitSkills(doc.skills), ...state.skills])].join(', ')
  return doc
}

function SectionIntro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="text-body font-semibold">{title}</h2>
      <p className="mt-0.5 text-caption text-foggy">{children}</p>
    </div>
  )
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-card border border-dashed border-[#b0b0b0] font-medium text-hof transition-colors hover:border-hof hover:bg-light"
    >
      <Plus size={16} aria-hidden="true" />
      {children}
    </button>
  )
}

export function Builder() {
  const { t, lang: uiLang } = useI18n()
  const { premium } = useAccount()
  const location = useLocation()
  const base = useId()
  const f = (n: string) => `${base}-${n}`

  const [doc, setDoc] = useState<ResumeDoc>(() => initialDoc(location.state as { summary?: string; skills?: string[] } | null))
  const [template, setTemplate] = useState<TemplateDef['id']>('classic')
  const [lang, setLang] = useState<Lang>(uiLang)
  const [section, setSection] = useState<SectionId>('basics')
  const [openRole, setOpenRole] = useState<string | null>(null)
  // Small screens show the editor or the preview, not both.
  const [view, setView] = useState<'edit' | 'preview'>('edit')

  const set = <K extends keyof ResumeDoc>(k: K, v: ResumeDoc[K]) => setDoc((d) => ({ ...d, [k]: v }))
  const setExp = (id: string, patch: Partial<ExperienceItem>) => setDoc((d) => ({ ...d, experience: d.experience.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
  const setEdu = (id: string, patch: Partial<EducationItem>) => setDoc((d) => ({ ...d, education: d.education.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
  const moveExp = (i: number, dir: -1 | 1) =>
    setDoc((d) => {
      const list = [...d.experience]
      ;[list[i], list[i + dir]] = [list[i + dir], list[i]]
      return { ...d, experience: list }
    })
  function addRole() {
    const id = uid()
    set('experience', [...doc.experience, { id, role: '', company: '', period: '', bullets: '' }])
    setOpenRole(id)
    requestAnimationFrame(() => document.getElementById(f(`r${id}`))?.focus())
  }
  function addEducation() {
    const id = uid()
    set('education', [...doc.education, { id, school: '', degree: '', period: '' }])
    requestAnimationFrame(() => document.getElementById(f(`d${id}`))?.focus())
  }

  // Live readability score from the server once typing pauses.
  const docText = useDebounced(docToText(doc, lang))
  const atsQuery = useQuery({ queryKey: ['builder-ats', docText], queryFn: () => checkAts(docText), enabled: docText.length >= 50, staleTime: Infinity, placeholderData: keepPreviousData, retry: false })
  const ats = docText.length >= 50 ? atsQuery.data?.score : undefined

  const { ready } = useAi()
  const summaryAi = useMutation({
    mutationFn: () => aiSummary(doc.title, splitSkills(doc.skills), doc.experience.map((e) => `${e.role}, ${e.company}\n${e.bullets}`).join('\n\n')),
    onSuccess: (text) => set('summary', text),
  })
  const bulletsAi = useMutation({
    mutationFn: async (e: ExperienceItem) => {
      const lines = e.bullets.split('\n')
      const idx = lines.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0)
      const out = await aiBullets(idx.map((i) => lines[i].trim()), e.role)
      idx.forEach((i, k) => (lines[i] = out[k]))
      return { id: e.id, bullets: lines.join('\n') }
    },
    onSuccess: ({ id, bullets }) => setExp(id, { bullets }),
  })
  const draftSummary = useMutation({ mutationFn: () => suggestSummaryText(doc.title, doc.skills, doc.experience[0]?.company || null), onSuccess: (text) => set('summary', text) })
  const draftBullets = useMutation({
    mutationFn: async (e: ExperienceItem) => ({ id: e.id, bullets: (await strengthenBullets(e.bullets.split('\n'))).join('\n') }),
    onSuccess: ({ id, bullets }) => setExp(id, { bullets }),
  })
  const aiError = summaryAi.error ?? bulletsAi.error ?? draftSummary.error ?? draftBullets.error

  const chosen = TEMPLATES.find((x) => x.id === template)!
  const locked = chosen.premium && !premium
  const checks = completion(doc)
  const doneCount = checks.filter((c) => c.done).length
  const doneOf = (id: SectionId) => checks.find((c) => c.id === id)?.done
  const empty = isEmptyDoc(doc)
  const skillCount = splitSkills(doc.skills).length
  const summaryLen = doc.summary.trim().length
  const step = ORDER.indexOf(section)

  function clearAll() {
    if (empty || window.confirm('Clear the whole resume? This cannot be undone.')) {
      setDoc(structuredClone(EMPTY_DOC))
      setSection('basics')
    }
  }
  function loadExample() {
    setDoc(structuredClone(EXAMPLE_DOC))
    setOpenRole(EXAMPLE_DOC.experience[0].id)
  }

  const panels: Record<SectionId, React.ReactNode> = {
    basics: (
      <>
        <SectionIntro title="The basics">How recruiters will contact you. Use a professional email and the title you are applying as.</SectionIntro>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor={f('name')}>
            <input id={f('name')} name="name" autoComplete="name" className={inputClass} placeholder="Alex Morgan" value={doc.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field label="Job title" htmlFor={f('title')}>
            <input id={f('title')} name="title" autoComplete="organization-title" className={inputClass} placeholder="Full Stack Developer" value={doc.title} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label="Email" htmlFor={f('email')}>
            <input id={f('email')} name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} placeholder="you@example.com" value={doc.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Phone" htmlFor={f('phone')} optional>
            <input id={f('phone')} name="phone" type="tel" autoComplete="tel" className={inputClass} value={doc.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Location" htmlFor={f('loc')} optional>
            <input id={f('loc')} name="location" autoComplete="address-level2" className={inputClass} placeholder="City, Country" value={doc.location} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <Field label="Profile link" htmlFor={f('link')} optional>
            <input id={f('link')} name="link" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} placeholder="linkedin.com/in/you" value={doc.link} onChange={(e) => set('link', e.target.value)} />
          </Field>
        </div>
      </>
    ),
    summary: (
      <>
        <SectionIntro title="Professional summary">Two or three sentences: your role, your years of experience, and the strengths that matter most for the jobs you want.</SectionIntro>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-3">
            <label htmlFor={f('sum')} className="text-caption font-semibold">
              Summary
            </label>
            <div className="flex gap-2">
              {ready && (
                <Button size="sm" onClick={() => summaryAi.mutate()} disabled={summaryAi.isPending}>
                  <Sparkles size={14} aria-hidden="true" />
                  {summaryAi.isPending ? 'Writing...' : 'Write with AI'}
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => draftSummary.mutate()} disabled={draftSummary.isPending}>
                <Wand2 size={14} aria-hidden="true" />
                {draftSummary.isPending ? 'Drafting...' : 'Draft from template'}
              </Button>
            </div>
          </div>
          <textarea
            id={f('sum')}
            name="summary"
            rows={6}
            aria-describedby={f('sum-hint')}
            className={cx(inputClass, 'resize-y leading-5')}
            placeholder="Full stack developer with 5 years of experience building web applications with Python and React..."
            value={doc.summary}
            onChange={(e) => set('summary', e.target.value)}
          />
          <div id={f('sum-hint')} className="flex items-center justify-between gap-3 text-caption">
            <span className="text-foggy">
              {summaryLen === 0
                ? `Aim for ${SUMMARY_RANGE[0]} to ${SUMMARY_RANGE[1]} characters.`
                : summaryLen < SUMMARY_RANGE[0]
                  ? 'A little short. Add your strongest result or specialism.'
                  : summaryLen > SUMMARY_RANGE[1]
                    ? 'Getting long. Recruiters skim; keep it to three sentences.'
                    : 'Good length.'}
            </span>
            <span className={cx('tabular-nums', summaryLen > SUMMARY_RANGE[1] ? 'text-warning' : 'text-foggy')}>{summaryLen}</span>
          </div>
        </div>
      </>
    ),
    experience: (
      <>
        <SectionIntro title="Work experience">Most recent first. Each bullet should show what you did and what changed because of it.</SectionIntro>
        <div className="flex flex-col gap-3">
          {doc.experience.map((e, i) => (
            <RoleEditor
              key={e.id}
              item={e}
              index={i}
              total={doc.experience.length}
              open={openRole === e.id}
              onToggle={(o) => setOpenRole(o ? e.id : openRole === e.id ? null : openRole)}
              onChange={(patch) => setExp(e.id, patch)}
              onMove={(dir) => moveExp(i, dir)}
              onRemove={() => set('experience', doc.experience.filter((x) => x.id !== e.id))}
              ai={{ ready, pending: bulletsAi.isPending && bulletsAi.variables?.id === e.id, run: () => bulletsAi.mutate(e) }}
              draft={{ pending: draftBullets.isPending && draftBullets.variables?.id === e.id, run: () => draftBullets.mutate(e) }}
              fieldId={f}
            />
          ))}
          <AddButton onClick={addRole}>{doc.experience.length ? 'Add another role' : 'Add your first role'}</AddButton>
        </div>
      </>
    ),
    education: (
      <>
        <SectionIntro title="Education">Degrees, diplomas or bootcamps. Leave out school results unless they are recent and strong.</SectionIntro>
        <div className="flex flex-col gap-3">
          {doc.education.map((e, i) => (
            <fieldset key={e.id} className="rounded-card border border-border p-4">
              <legend className="sr-only">Education {i + 1}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Degree or course" htmlFor={f(`d${e.id}`)}>
                  <input id={f(`d${e.id}`)} name="degree" className={inputClass} placeholder="BSc Computer Science" value={e.degree} onChange={(ev) => setEdu(e.id, { degree: ev.target.value })} />
                </Field>
                <Field label="School" htmlFor={f(`s${e.id}`)}>
                  <input id={f(`s${e.id}`)} name="school" className={inputClass} value={e.school} onChange={(ev) => setEdu(e.id, { school: ev.target.value })} />
                </Field>
                <Field label="Dates" htmlFor={f(`q${e.id}`)}>
                  <input id={f(`q${e.id}`)} name="period" className={inputClass} placeholder="2015 – 2019" value={e.period} onChange={(ev) => setEdu(e.id, { period: ev.target.value })} />
                </Field>
                <div className="flex items-end justify-end">
                  <Button variant="ghost" size="sm" className="hover:text-danger" onClick={() => set('education', doc.education.filter((x) => x.id !== e.id))}>
                    <Trash2 size={14} aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              </div>
            </fieldset>
          ))}
          {!doc.education.length && (
            <div className="flex flex-col items-center gap-2 rounded-card bg-light px-6 py-8 text-center">
              <GraduationCap size={20} className="text-foggy" aria-hidden="true" />
              <p className="text-caption text-foggy">No education added yet.</p>
            </div>
          )}
          <AddButton onClick={addEducation}>Add education</AddButton>
        </div>
      </>
    ),
    skills: (
      <>
        <SectionIntro title="Skills">The tools and methods you can discuss in an interview. Match the wording used in job descriptions.</SectionIntro>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={f('skills')} className="text-caption font-semibold">
            Your skills
          </label>
          <SkillsInput id={f('skills')} value={doc.skills} onChange={(v) => set('skills', v)} describedBy={f('skills-hint')} />
          <p id={f('skills-hint')} className="flex justify-between gap-3 text-caption text-foggy">
            <span>Press Enter or comma to add. Paste a list to add several at once.</span>
            <span className="tabular-nums">{skillCount} added</span>
          </p>
        </div>
      </>
    ),
    design: (
      <>
        <SectionIntro title="Design">Classic and Modern read cleanly in applicant tracking systems. Premium layouts unlock in Account.</SectionIntro>
        <div className="flex flex-col gap-6">
          <TemplatePicker value={template} onChange={setTemplate} premium={premium} />
          {locked && (
            <p role="status" className="flex items-start gap-2 rounded-small bg-[#fdf1e6] p-3 text-caption text-warning">
              <Lock size={14} className="mt-px shrink-0" aria-hidden="true" />
              <span>
                {chosen.name} is a Premium template. You can preview it; <Link to="/account" className="font-semibold underline underline-offset-2">unlock it in Account</Link> to export.
              </span>
            </p>
          )}
          <Field label="Resume language" htmlFor={f('lang')} hint="Changes the section headings in the document.">
            <Select id={f('lang')} name="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </>
    ),
  }

  const atsTone = ats === undefined ? 'neutral' : ats >= 80 ? 'success' : ats >= 55 ? 'warning' : 'danger'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('nav.builder')}
        title="Build your resume"
        description="Fill in each section and watch the page update. Export a PDF when it reads the way you want."
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={clearAll} disabled={empty}>
              <RotateCcw size={14} aria-hidden="true" />
              Clear
            </Button>
            <CopyButton text={docToText(doc, lang)} label="Copy text" />
            <Button size="sm" disabled={locked || empty} onClick={() => window.print()} title={locked ? 'Unlock this template in Account to export' : undefined}>
              <FileDown size={14} aria-hidden="true" />
              Export PDF
            </Button>
          </>
        }
      />

      {/* Edit / Preview switch for screens too narrow for both panes. */}
      <fieldset className="no-print grid grid-cols-2 rounded-pill bg-light p-1 xl:hidden">
        <legend className="sr-only">View</legend>
        {(['edit', 'preview'] as const).map((v) => (
          <label key={v} className="cursor-pointer">
            <input type="radio" name="builder-view" value={v} checked={view === v} onChange={() => setView(v)} className="peer sr-only" />
            <span className="flex h-9 items-center justify-center gap-1.5 rounded-pill text-caption font-semibold text-foggy transition-colors peer-checked:bg-white peer-checked:text-hof peer-checked:shadow-[0_1px_3px_rgb(0_0_0/0.12)] peer-focus-visible:outline-2">
              {v === 'edit' ? <PencilLine size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              {v === 'edit' ? 'Edit' : 'Preview'}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
        {/* ---------- Editor ---------- */}
        <div className={cx('no-print min-w-0 flex-col gap-4', view === 'edit' ? 'flex' : 'hidden xl:flex')}>
          <AiConsent />
          <p role="alert" className="text-caption text-danger empty:hidden">
            {aiError instanceof Error ? aiError.message : ''}
          </p>

          <section aria-label="Resume editor" className="rounded-card border border-border bg-white">
            <Tabs
              label="Resume sections"
              value={section}
              onChange={(id) => setSection(id as SectionId)}
              listClassName="gap-5 px-5"
              panelClassName="p-5 sm:p-6"
              tabs={ORDER.map((id) => ({ id, label: LABELS[id], done: id === 'design' ? undefined : doneOf(id), content: panels[id] }))}
            />
            <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
              <Button variant="ghost" size="sm" disabled={step === 0} onClick={() => setSection(ORDER[step - 1])}>
                <ArrowLeft size={14} aria-hidden="true" />
                {step > 0 ? LABELS[ORDER[step - 1]] : 'Back'}
              </Button>
              <span className="text-caption text-foggy tabular-nums">
                {step + 1} / {ORDER.length}
              </span>
              {step < ORDER.length - 1 ? (
                <Button variant="secondary" size="sm" onClick={() => setSection(ORDER[step + 1])}>
                  {LABELS[ORDER[step + 1]]}
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              ) : (
                <Button size="sm" disabled={locked || empty} onClick={() => window.print()}>
                  <FileDown size={14} aria-hidden="true" />
                  Export PDF
                </Button>
              )}
            </div>
          </section>
        </div>

        {/* ---------- Preview ---------- */}
        <div className={cx('min-w-0 xl:sticky xl:top-6 print:block', view === 'preview' ? 'block' : 'hidden xl:block')}>
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="font-semibold">Preview</h2>
              <Badge>
                {chosen.name}
                {locked && <Lock size={11} aria-hidden="true" />}
              </Badge>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2" title={checks.filter((c) => !c.done).map((c) => `Missing: ${c.label}`).join('\n') || 'All sections complete'}>
                <span className="text-caption text-foggy">Complete</span>
                <progress className="meter w-16" value={doneCount} max={checks.length} aria-label={`${doneCount} of ${checks.length} sections complete`} style={{ '--fill': 'var(--color-babu)' } as React.CSSProperties} />
                <span className="text-caption font-semibold tabular-nums">
                  {doneCount}/{checks.length}
                </span>
              </div>
              <Badge tone={atsTone}>{ats === undefined ? 'ATS score after more content' : `ATS ${ats}/100`}</Badge>
            </div>
          </div>

          {/* The page sits on a neutral desk so it reads as paper. */}
          <div className="relative rounded-card bg-light p-3 sm:p-6 print:bg-transparent print:p-0">
            <div className="shadow-card print:shadow-none">
              <ResumeDocView doc={doc} template={template} lang={lang} />
            </div>

            {empty && (
              <div className="no-print absolute inset-0 grid place-items-center p-6">
                <div className="flex max-w-xs flex-col items-center gap-3 rounded-card border border-border bg-white/95 p-6 text-center shadow-floating backdrop-blur-sm">
                  <span className="grid size-10 place-items-center rounded-pill bg-light">
                    <PencilLine size={18} aria-hidden="true" />
                  </span>
                  <p className="font-semibold">Your page is empty</p>
                  <p className="text-caption text-foggy">Start typing in the editor, or load an example to see a finished resume and edit from there.</p>
                  <Button variant="secondary" size="sm" onClick={loadExample}>
                    Load example
                  </Button>
                </div>
              </div>
            )}
          </div>

          {!empty && doneCount < checks.length && (
            <ul className="no-print mt-3 flex flex-wrap gap-2" aria-label="Still to add">
              {checks
                .filter((c) => !c.done)
                .map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSection(c.id)
                        setView('edit')
                      }}
                      className="inline-flex h-7 items-center gap-1.5 rounded-pill border border-dashed border-[#b0b0b0] px-2.5 text-caption text-hof transition-colors hover:border-hof"
                    >
                      <Plus size={12} aria-hidden="true" />
                      {c.label}
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </div>

      {!empty && (
        <PrintPortal title={docTitle(doc.name || undefined, 'Resume')}>
          {locked ? (
            <p>{chosen.name} is a Premium template. Unlock it in Account to export, or choose Classic or Modern.</p>
          ) : (
            <ResumeDocView doc={doc} template={template} lang={lang} />
          )}
        </PrintPortal>
      )}
    </div>
  )
}
