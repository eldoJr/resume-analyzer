/** File-name-safe document title, e.g. "Alex Morgan - Resume". Browsers use it as the default PDF name. */
export const docTitle = (...parts: (string | undefined | null)[]) =>
  parts
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(' - ')
    .replace(/[\\/:*?"<>|]+/g, ' ')

export const printDate = () => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

export const atsVerdict = (score: number) => (score >= 80 ? 'Easy for an ATS to read' : score >= 55 ? 'Readable, with fixes worth making' : 'Likely to be misread')
