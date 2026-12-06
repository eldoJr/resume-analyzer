import type { Lang } from '../lib/i18n'
import { cx } from '../lib/format'
import { SECTION_LABELS, splitBullets, splitSkills, type ResumeDoc, type TemplateDef } from '../lib/resumeDoc'

const contact = (d: ResumeDoc) => [d.email, d.phone, d.location, d.link].filter(Boolean)

function Experience({ doc, heading }: { doc: ResumeDoc; heading: string }) {
  if (!doc.experience.length) return null
  return (
    <section>
      <h3 className="doc-h">{heading}</h3>
      {doc.experience.map((e) => (
        <div key={e.id} className="mt-2.5 break-inside-avoid">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">
              {e.role}
              {e.company && <span className="font-normal">, {e.company}</span>}
            </p>
            <p className="text-[0.75em] opacity-70">{e.period}</p>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {splitBullets(e.bullets).map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function Education({ doc, heading }: { doc: ResumeDoc; heading: string }) {
  if (!doc.education.length) return null
  return (
    <section>
      <h3 className="doc-h">{heading}</h3>
      {doc.education.map((e) => (
        <div key={e.id} className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3">
          <p>
            <span className="font-semibold">{e.degree}</span>
            {e.school && `, ${e.school}`}
          </p>
          <p className="text-[0.75em] opacity-70">{e.period}</p>
        </div>
      ))}
    </section>
  )
}

/** A4-proportioned preview. Printing the page prints only `.resume-paper` (see index.css). */
export function ResumeDocView({ doc, template, lang }: { doc: ResumeDoc; template: TemplateDef['id']; lang: Lang }) {
  const L = SECTION_LABELS[lang]
  const skills = splitSkills(doc.skills)
  const summary = doc.summary.trim() && (
    <section>
      <h3 className="doc-h">{L.summary}</h3>
      <p className="mt-1.5">{doc.summary}</p>
    </section>
  )
  const skillsBlock = skills.length > 0 && (
    <section>
      <h3 className="doc-h">{L.skills}</h3>
      <p className="mt-1.5">{skills.join(' · ')}</p>
    </section>
  )

  if (template === 'sidebar') {
    return (
      <article className={cx('resume-paper doc-sidebar grid grid-cols-[32%_1fr] text-[0.8125rem] leading-[1.45]')} aria-label="Resume preview">
        <aside className="bg-[#f3f3f3] p-6">
          <h2 className="text-[1.5em] leading-tight font-bold">{doc.name || 'Your name'}</h2>
          <p className="mt-1 text-pink">{doc.title}</p>
          <ul className="mt-5 space-y-1 break-words text-[0.9em]">
            {contact(doc).map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {skills.length > 0 && (
            <section className="mt-6">
              <h3 className="doc-h">{L.skills}</h3>
              <ul className="mt-2 space-y-1">
                {skills.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
        <div className="space-y-5 p-6">
          {summary}
          <Experience doc={doc} heading={L.experience} />
          <Education doc={doc} heading={L.education} />
        </div>
      </article>
    )
  }

  const header =
    template === 'executive' ? (
      <header className="bg-hof px-8 py-7 text-white">
        <h2 className="text-[2em] leading-tight font-bold tracking-tight">{doc.name || 'Your name'}</h2>
        <p className="mt-0.5 text-[1.1em] text-[#ffb3be]">{doc.title}</p>
        <p className="mt-2 text-[0.9em] opacity-80">{contact(doc).join('  |  ')}</p>
      </header>
    ) : template === 'modern' ? (
      <header className="px-8 pt-8">
        <h2 className="text-[2em] leading-tight font-bold tracking-tight">{doc.name || 'Your name'}</h2>
        <p className="text-[1.1em] font-medium text-pink">{doc.title}</p>
        <p className="mt-1 text-[0.9em] text-foggy">{contact(doc).join('  |  ')}</p>
      </header>
    ) : (
      <header className="px-8 pt-8 text-center">
        <h2 className="text-[2em] leading-tight font-bold">{doc.name || 'Your name'}</h2>
        <p className="text-[1.05em] italic">{doc.title}</p>
        <p className="mt-1 text-[0.9em] opacity-75">{contact(doc).join('  |  ')}</p>
      </header>
    )

  return (
    <article className={cx('resume-paper text-[0.8125rem] leading-[1.45]', `doc-${template}`)} aria-label="Resume preview">
      {header}
      <div className="space-y-5 px-8 py-6">
        {summary}
        <Experience doc={doc} heading={L.experience} />
        <Education doc={doc} heading={L.education} />
        {skillsBlock}
      </div>
    </article>
  )
}
