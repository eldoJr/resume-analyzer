import type { ReactNode } from 'react'
import { LogoMark } from '../LogoMark'

/** Header for ResumeIQ's own reports (ATS check, match report). Never used on resumes or letters. */
export function PrintBrandHeader({ kind, date }: { kind: string; date: string }) {
  return (
    <header className="pr-brand">
      <span className="pr-brand-name">
        <LogoMark className="pr-logo" />
        <span>
          Resume<span className="pr-accent">IQ</span>
        </span>
      </span>
      <span className="pr-brand-meta">
        {kind} · {date}
      </span>
    </header>
  )
}

export function PrintFooter({ children }: { children: ReactNode }) {
  return <footer className="pr-footer">{children}</footer>
}
