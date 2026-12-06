import type { Lang } from './i18n'
import type { Analysis, Tone } from './types'

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/ai/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(body as object), consent: true }) })
  } catch {
    throw new Error('Could not reach the server. Please try again.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'The AI request failed. Please try again.')
  }
  return res.json()
}

export interface AiTailor {
  summary: string
  bullets: { original: string; suggestion: string }[]
  tips: string[]
  droppedForInventedNumbers: number
}
const jobOf = (r: Analysis) => ({ title: r.job.title, company: r.job.company, description: r.job.description })

export const aiTailor = (r: Analysis) =>
  post<AiTailor>('tailor', {
    resumeText: r.resumeText,
    job: jobOf(r),
    missingSkills: r.skills.missing.map((s) => s.name),
    matchedSkills: r.skills.matched.map((s) => s.name),
  })

export const aiCoverLetter = (r: Analysis, o: { language: Lang; tone: Tone; name: string; extra: string }) =>
  post<{ letter: string }>('cover-letter', { resumeText: r.resumeText, job: jobOf(r), ...o }).then((x) => x.letter)

export const aiBullets = (bullets: string[], role: string) => post<{ bullets: string[] }>('bullets', { bullets, role }).then((x) => x.bullets)

export const aiSummary = (title: string, skills: string[], experience: string) =>
  post<{ summary: string }>('summary', { title, skills, experience }).then((x) => x.summary)
