import { LogoMark } from '../components/LogoMark'
import { ButtonLink } from '../components/ui'

export function NotFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <LogoMark className="size-12 text-border" />
      <h1 className="text-heading-2 font-semibold">This page could not be found</h1>
      <p className="max-w-[44ch] text-foggy">The report may have been deleted, or the link is out of date. Reports only last for the current session.</p>
      <ButtonLink to="/" variant="secondary" className="mt-2">
        Back to overview
      </ButtonLink>
    </div>
  )
}
