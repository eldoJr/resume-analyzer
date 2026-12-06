import { ArrowDown, ArrowUp, ChevronDown, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { inputClass } from '../styles'
import { Button, Field } from '../ui'
import { cx } from '../../lib/format'
import { isQuantified, splitBullets, type ExperienceItem } from '../../lib/resumeDoc'

interface Props {
  item: ExperienceItem
  index: number
  total: number
  open: boolean
  onToggle: (open: boolean) => void
  onChange: (patch: Partial<ExperienceItem>) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  ai: { ready: boolean; pending: boolean; run: () => void }
  draft: { pending: boolean; run: () => void }
  fieldId: (n: string) => string
}

/** One role as a collapsible card. The summary line shows what the role says without opening it. */
export function RoleEditor({ item: e, index, total, open, onToggle, onChange, onMove, onRemove, ai, draft, fieldId: f }: Props) {
  const bullets = splitBullets(e.bullets)
  const withNumbers = bullets.filter(isQuantified).length
  const coachId = f(`coach-${e.id}`)
  const heading = e.role.trim() || `Role ${index + 1}`

  return (
    <details open={open} onToggle={(ev) => onToggle((ev.currentTarget as HTMLDetailsElement).open)} className="group rounded-card border border-border bg-white transition-colors open:border-[#b0b0b0]">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-card px-4 py-3 select-none [&::-webkit-details-marker]:hidden">
        <span className="grid size-7 shrink-0 place-items-center rounded-pill bg-light text-caption font-semibold tabular-nums">{index + 1}</span>
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate font-medium', !e.role.trim() && 'text-foggy')}>{heading}</span>
          <span className="block truncate text-caption text-foggy">{[e.company, e.period].filter(Boolean).join(' · ') || 'Add company and dates'}</span>
        </span>
        {bullets.length > 0 && <span className="hidden text-caption text-foggy tabular-nums sm:inline">{bullets.length} bullets</span>}
        <ChevronDown size={16} className="shrink-0 text-foggy transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>

      <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
        <Field label="Role" htmlFor={f(`r${e.id}`)}>
          <input id={f(`r${e.id}`)} name="role" className={inputClass} placeholder="e.g. Software Engineer" value={e.role} onChange={(ev) => onChange({ role: ev.target.value })} />
        </Field>
        <Field label="Company" htmlFor={f(`c${e.id}`)}>
          <input id={f(`c${e.id}`)} name="company" autoComplete="organization" className={inputClass} value={e.company} onChange={(ev) => onChange({ company: ev.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Dates" htmlFor={f(`p${e.id}`)}>
            <input id={f(`p${e.id}`)} name="period" className={inputClass} placeholder="e.g. 2021 – Present" value={e.period} onChange={(ev) => onChange({ period: ev.target.value })} />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor={f(`b${e.id}`)} className="text-caption font-semibold">
            Achievements
          </label>
          <textarea
            id={f(`b${e.id}`)}
            name="bullets"
            rows={5}
            aria-describedby={coachId}
            placeholder={'One achievement per line, e.g.\nCut page load time by 40% by moving images to a CDN.'}
            className={cx(inputClass, 'resize-y leading-5')}
            value={e.bullets}
            onChange={(ev) => onChange({ bullets: ev.target.value })}
          />
          {/* Bullet coach: the single biggest lever on resume quality is measurable results. */}
          <div id={coachId} className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-caption text-foggy">
              {bullets.length === 0
                ? 'One bullet per line. Lead with a verb and end with a result.'
                : `${bullets.length} bullet${bullets.length > 1 ? 's' : ''} · ${withNumbers} with a measurable result`}
            </p>
            {bullets.length > 0 && (
              <span className="flex items-center gap-1" aria-hidden="true">
                {bullets.map((b, i) => (
                  <span key={i} className={cx('h-1.5 w-4 rounded-pill', isQuantified(b) ? 'bg-babu' : 'bg-border')} />
                ))}
              </span>
            )}
          </div>
          {bullets.length > 0 && withNumbers < bullets.length && (
            <p className="text-caption text-foggy">Add a number you can stand behind, such as time saved, users served or revenue, to the grey bullets.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {ai.ready && (
              <Button size="sm" disabled={ai.pending || !e.bullets.trim()} onClick={ai.run}>
                <Sparkles size={14} aria-hidden="true" />
                {ai.pending ? 'Writing...' : 'Strengthen with AI'}
              </Button>
            )}
            <Button variant="secondary" size="sm" disabled={draft.pending || !e.bullets.trim()} onClick={draft.run}>
              <Wand2 size={14} aria-hidden="true" />
              {draft.pending ? 'Working...' : ai.ready ? 'Template' : 'Strengthen bullets'}
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={`Move ${heading} up`} disabled={index === 0} onClick={() => onMove(-1)}>
              <ArrowUp size={15} aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Move ${heading} down`} disabled={index === total - 1} onClick={() => onMove(1)}>
              <ArrowDown size={15} aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Remove ${heading}`} onClick={onRemove} className="hover:text-danger">
              <Trash2 size={15} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </details>
  )
}
