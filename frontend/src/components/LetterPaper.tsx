import { useLayoutEffect, useRef, type ReactNode } from 'react'

export interface LetterMeta {
  name: string
  contact: string[]
  date: string
  recipient: string[]
  subject: string
}

/** Letterhead, date, recipient and subject. Shared by the on-screen editor and the printed PDF. */
export function LetterHead({ meta }: { meta: LetterMeta }) {
  return (
    <>
      <header>
        <p className="letter-name">{meta.name || 'Your name'}</p>
        {meta.contact.length > 0 && <p className="letter-contact">{meta.contact.join('  ·  ')}</p>}
      </header>
      <hr className="letter-rule" />
      <div className="letter-meta">
        <p>{meta.date}</p>
        {meta.recipient.length > 0 && (
          <p style={{ marginTop: '0.9em' }}>
            {meta.recipient.map((l, i) => (
              <span key={i} style={{ display: 'block' }}>
                {l}
              </span>
            ))}
          </p>
        )}
      </div>
      <p className="letter-subject">{meta.subject}</p>
    </>
  )
}

/** Letter body as paragraphs, split on blank lines. Single line breaks are kept (e.g. the sign-off). */
export function LetterBody({ text }: { text: string }) {
  const paras = text.trim().split(/\n\s*\n/)
  return (
    <div className="letter-body">
      {paras.map((p, i) => (
        <p key={i} style={{ whiteSpace: 'pre-line' }}>
          {p}
        </p>
      ))}
    </div>
  )
}

/** Borderless textarea that grows with its content, so editing feels like writing on the page. */
export function AutoGrowTextarea({ value, onChange, id, label, children }: { value: string; onChange: (v: string) => void; id: string; label: string; children?: ReactNode }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {children}
      <textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck
        className="block w-full resize-none overflow-hidden rounded-small bg-transparent p-0 leading-[inherit] text-[inherit] outline-offset-8 focus:outline-none focus-visible:outline-2 focus-visible:outline-border"
      />
    </>
  )
}
