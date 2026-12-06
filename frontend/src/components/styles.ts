/** Class-name helpers and tone maps shared by the UI primitives. */
import { cx } from '../lib/format'
import type { Priority } from '../lib/types'

export type Variant = 'primary' | 'secondary' | 'ghost'
export type Size = 'sm' | 'md' | 'icon' | 'icon-sm'

const base =
  'inline-flex items-center justify-center gap-2 rounded-pill font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'
const variants: Record<Variant, string> = {
  primary: 'bg-pink text-white hover:bg-[#d70466] shadow-[0_1px_2px_rgb(0_0_0/0.08)]',
  secondary: 'border border-border bg-white text-hof hover:border-hof',
  ghost: 'text-hof hover:bg-light',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-caption',
  md: 'h-10 px-4 text-small',
  icon: 'size-10',
  'icon-sm': 'size-8',
}

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cx(base, variants[variant], sizes[size], extra)

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'brand'
export const tones: Record<Tone, string> = {
  neutral: 'bg-light text-hof',
  success: 'bg-[#e6f4f2] text-success',
  warning: 'bg-[#fdf1e6] text-warning',
  danger: 'bg-[#fbeceb] text-danger',
  brand: 'bg-[#fdecef] text-[#c1123c]',
}

export const priorityTone: Record<Priority, Tone> = { high: 'danger', medium: 'warning', low: 'neutral' }
export const priorityLabel: Record<Priority, string> = { high: 'High impact', medium: 'Medium impact', low: 'Low impact' }

export function scoreTone(score: number): Tone {
  if (score >= 75) return 'success'
  if (score >= 50) return 'warning'
  return 'danger'
}

export const inputClass =
  'w-full rounded-small border border-[#b0b0b0] bg-white px-3 py-2.5 text-small text-hof placeholder:text-foggy transition-[border-color,box-shadow] hover:border-hof focus:border-hof focus:shadow-[0_0_0_1px_var(--color-hof)] focus:outline-none user-invalid:border-danger'
