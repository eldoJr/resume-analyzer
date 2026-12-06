import { Check, Lock } from 'lucide-react'
import { cx } from '../../lib/format'
import { TEMPLATES, type TemplateDef } from '../../lib/resumeDoc'

/** Schematic page drawn with boxes, so each option shows its layout instead of only describing it. */
function Thumb({ id }: { id: TemplateDef['id'] }) {
  const line = (w: string, extra?: string) => <span className={cx('block h-[3px] rounded-pill bg-[#d9d9d9]', extra)} style={{ width: w }} />
  const body = (
    <span className="flex flex-col gap-[5px]">
      {line('38%', id === 'classic' ? 'bg-[#9a9a9a]' : id === 'executive' ? 'bg-pink/70' : 'bg-pink/70')}
      {line('92%')}
      {line('84%')}
      {line('88%')}
      <span className="h-1" />
      {line('34%', id === 'classic' ? 'bg-[#9a9a9a]' : 'bg-pink/70')}
      {line('90%')}
      {line('70%')}
    </span>
  )
  return (
    <span aria-hidden="true" className="block aspect-[1/1.18] w-full overflow-hidden rounded-[6px] border border-border bg-white">
      {id === 'sidebar' ? (
        <span className="grid h-full grid-cols-[34%_1fr]">
          <span className="flex flex-col gap-[5px] bg-[#f1f1f1] p-2.5">
            {line('80%', 'h-[5px] bg-[#9a9a9a]')}
            {line('60%', 'bg-pink/70')}
            <span className="h-1.5" />
            {line('90%')}
            {line('70%')}
            {line('80%')}
          </span>
          <span className="p-2.5">{body}</span>
        </span>
      ) : (
        <span className="flex h-full flex-col">
          {id === 'executive' ? (
            <span className="flex flex-col gap-[5px] bg-hof p-2.5">
              {line('55%', 'h-[5px] bg-white/90')}
              {line('35%', 'bg-[#ffb3be]')}
            </span>
          ) : (
            <span className={cx('flex flex-col gap-[5px] px-2.5 pt-3', id === 'classic' && 'items-center')}>
              {line('55%', 'h-[5px] bg-[#6a6a6a]')}
              {line('35%', id === 'modern' ? 'bg-pink/70' : undefined)}
            </span>
          )}
          <span className="p-2.5">{body}</span>
        </span>
      )}
    </span>
  )
}

export function TemplatePicker({ value, onChange, premium }: { value: TemplateDef['id']; onChange: (id: TemplateDef['id']) => void; premium: boolean }) {
  return (
    <fieldset>
      <legend className="mb-3 text-caption font-semibold">Template</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
        {TEMPLATES.map((tp) => {
          const locked = tp.premium && !premium
          const selected = value === tp.id
          return (
            <label key={tp.id} className="group cursor-pointer">
              <input type="radio" name="template" value={tp.id} checked={selected} onChange={() => onChange(tp.id)} className="peer sr-only" aria-describedby={`tpl-${tp.id}-d`} />
              <span
                className={cx(
                  'relative block rounded-small border p-1.5 transition-[border-color,box-shadow] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2',
                  selected ? 'border-hof shadow-[0_0_0_1px_var(--color-hof)]' : 'border-border group-hover:border-[#b0b0b0]',
                )}
              >
                <Thumb id={tp.id} />
                {selected && (
                  <span className="absolute top-3 right-3 grid size-5 place-items-center rounded-pill bg-hof text-white">
                    <Check size={12} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </span>
              <span className="mt-2 flex items-center gap-1.5 px-0.5 font-medium">
                {tp.name}
                {tp.premium && (
                  <span className="inline-flex items-center gap-0.5 text-[0.6875rem] font-semibold text-foggy">
                    {locked && <Lock size={10} aria-hidden="true" />}
                    Pro
                    <span className="sr-only">{locked ? ', locked' : ''}</span>
                  </span>
                )}
              </span>
              <span id={`tpl-${tp.id}-d`} className="block px-0.5 text-caption text-foggy">
                {tp.description}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
