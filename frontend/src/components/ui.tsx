/**
 * Small UI primitives built on the design tokens. Native elements first; ARIA only where HTML has no equivalent.
 */
import { Check, ChevronDown } from 'lucide-react'
import { Link, type LinkProps } from 'react-router'
import { useId, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cx } from '../lib/format'
import { buttonClass, inputClass, tones, type Size, type Tone, type Variant } from './styles'

// ---------- Buttons ----------

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export function Button({ variant = 'primary', size = 'md', className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />
}

export function ButtonLink({ variant = 'primary', size = 'md', className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />
}

// ---------- Surfaces ----------

export function Card({ className, children, as: Tag = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article'; 'aria-labelledby'?: string }) {
  return (
    <Tag className={cx('print-flat rounded-card border border-border bg-white', className)} {...rest}>
      {children}
    </Tag>
  )
}

export function CardHeader({ title, id, action, description }: { title: string; id?: string; action?: ReactNode; description?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div>
        <h2 id={id} className="text-body font-semibold">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-caption text-foggy">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-caption font-medium tracking-wide text-foggy uppercase">{eyebrow}</p>}
        <h1 className="text-heading-2 font-semibold tracking-tight sm:text-[1.625rem] sm:leading-8">{title}</h1>
        {description && <p className="mt-1 max-w-[60ch] text-foggy">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

// ---------- Badges and chips ----------

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex h-6 items-center gap-1 rounded-pill px-2.5 text-caption font-medium whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  )
}

// ---------- Scores ----------

/** Accessible score ring on a native <progress>, styled in index.css (.score-ring). */
export function ScoreRing({ value, size = '9rem', thickness = '0.5rem', label, children }: { value: number; size?: string; thickness?: string; label: string; children?: ReactNode }) {
  return (
    <div className="relative grid shrink-0 place-items-center">
      <progress
        className="score-ring"
        value={value}
        max={100}
        aria-label={label}
        aria-valuetext={`${value} out of 100`}
        style={{ '--value': value, '--size': size, '--thickness': thickness } as React.CSSProperties}
      />
      <div className="absolute inset-0 grid place-items-center text-center" aria-hidden="true">
        {children ?? <span className="font-semibold tabular-nums">{value}</span>}
      </div>
    </div>
  )
}

export function Meter({ value, label, tone = 'hof' }: { value: number; label: string; tone?: 'hof' | 'pink' | 'success' }) {
  const fill = tone === 'pink' ? 'var(--color-pink)' : tone === 'success' ? 'var(--color-babu)' : 'var(--color-hof)'
  return <progress className="meter" value={value} max={100} aria-label={label} style={{ '--fill': fill } as React.CSSProperties} />
}

// ---------- Tabs (WAI-ARIA tabs pattern with roving tabindex; selection follows focus) ----------

export interface TabDef {
  id: string
  label: string
  count?: number
  /** Shows a check after the label, for sections the user has completed. */
  done?: boolean
  content: ReactNode
}

export function Tabs({ tabs, value, onChange, label, listClassName, panelClassName = 'pt-6' }: { tabs: TabDef[]; value: string; onChange: (id: string) => void; label: string; listClassName?: string; panelClassName?: string }) {
  const uid = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = Math.max(0, tabs.findIndex((t) => t.id === value))

  function onKeyDown(e: KeyboardEvent) {
    const last = tabs.length - 1
    const next = e.key === 'ArrowRight' ? (index === last ? 0 : index + 1) : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (next < 0) return
    e.preventDefault()
    onChange(tabs[next].id)
    refs.current[next]?.focus()
    refs.current[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <div>
      <div role="tablist" aria-label={label} className={cx('tablist no-print', listClassName)} onKeyDown={onKeyDown}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            id={`${uid}-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t.id === value}
            tabIndex={t.id === value ? 0 : -1}
            onClick={() => onChange(t.id)}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 text-caption text-foggy tabular-nums">{t.count}</span>}
            {t.done && (
              <>
                <Check size={13} strokeWidth={2.75} className="ml-1.5 inline-block -translate-y-px text-success" aria-hidden="true" />
                <span className="sr-only"> (complete)</span>
              </>
            )}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" aria-labelledby={`${uid}-tab-${t.id}`} hidden={t.id !== value}>
          {t.id === value && <div className={cx('page-enter', panelClassName)}>{t.content}</div>}
        </div>
      ))}
    </div>
  )
}

// ---------- Form fields ----------

export function Field({ label, hint, children, htmlFor, optional }: { label: string; hint?: string; children: ReactNode; htmlFor: string; optional?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-caption font-semibold">
        {label} {optional && <span className="font-normal text-foggy">(optional)</span>}
      </label>
      {children}
      {hint && <p className="text-caption text-foggy">{hint}</p>}
    </div>
  )
}

/**
 * Native <select> with one consistent look: no OS arrow, a chevron that stays clear of long text, and a muted
 * color while the empty "Choose..." option is showing. Keeps the platform picker, so touch and keyboard behave natively.
 */
export function Select({ className, wrapperClassName, compact, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { wrapperClassName?: string; compact?: boolean }) {
  return (
    <div className={cx('relative', compact ? 'inline-block' : 'w-full', wrapperClassName)}>
      <select
        className={cx(
          inputClass,
          'min-h-11 cursor-pointer appearance-none truncate pr-10 [&>option]:text-hof has-[option[value=""]:checked]:text-foggy disabled:cursor-not-allowed disabled:bg-light',
          compact && 'h-10 min-h-0 w-auto rounded-pill py-0 pl-4 pr-9',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown size={16} aria-hidden="true" className={cx('pointer-events-none absolute top-1/2 -translate-y-1/2 text-foggy', compact ? 'right-3' : 'right-3.5')} />
    </div>
  )
}

/** Native checkbox exposed as a switch. */
export function Switch({ id, checked, onChange, label, description }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-4">
      <div>
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="mt-0.5 text-caption text-foggy">
            {description}
          </p>
        )}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        onChange={(e) => onChange(e.target.checked)}
        className="relative mt-0.5 h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-pill bg-[#b0b0b0] transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-pill before:bg-white before:shadow-[0_1px_2px_rgb(0_0_0/0.2)] before:transition-transform checked:bg-hof checked:before:translate-x-4"
      />
    </div>
  )
}

// ---------- Misc ----------

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-[4px] border border-border bg-light px-1.5 font-sans text-caption text-foggy">{children}</kbd>
}

export function Divider() {
  return <hr className="border-0 border-t border-border" />
}
