import { X } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { splitSkills } from '../../lib/resumeDoc'

/**
 * Chip input over the comma-separated `skills` string. Enter or comma adds a skill, Backspace on an
 * empty field removes the last one, and pasting a comma-separated list adds them all.
 */
export function SkillsInput({ id, value, onChange, describedBy }: { id: string; value: string; onChange: (v: string) => void; describedBy?: string }) {
  const [draft, setDraft] = useState('')
  const skills = splitSkills(value)

  function add(raw: string) {
    const incoming = splitSkills(raw)
    if (!incoming.length) return
    const seen = new Set(skills.map((s) => s.toLowerCase()))
    const next = [...skills, ...incoming.filter((s) => !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))]
    onChange(next.join(', '))
    setDraft('')
  }

  const remove = (i: number) => onChange(skills.filter((_, k) => k !== i).join(', '))

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && skills.length) {
      remove(skills.length - 1)
    }
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-small border border-[#b0b0b0] bg-white p-1.5 transition-[border-color,box-shadow] hover:border-hof has-[input:focus]:border-hof has-[input:focus]:shadow-[0_0_0_1px_var(--color-hof)]">
      <ul className="contents" aria-label="Added skills">
        {skills.map((s, i) => (
          <li key={s} className="inline-flex h-7 items-center gap-1 rounded-pill bg-light pr-1 pl-2.5 text-caption font-medium">
            {s}
            <button type="button" onClick={() => remove(i)} aria-label={`Remove ${s}`} className="grid size-5 place-items-center rounded-pill text-foggy transition-colors hover:bg-white hover:text-hof">
              <X size={12} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <input
        id={id}
        value={draft}
        onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
        aria-describedby={describedBy}
        autoComplete="off"
        enterKeyHint="done"
        placeholder={skills.length ? 'Add another' : 'e.g. Python, then press Enter'}
        className="h-7 min-w-32 flex-1 bg-transparent px-1.5 text-small placeholder:text-foggy focus:outline-none"
      />
    </div>
  )
}
