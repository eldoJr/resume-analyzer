import type { Lang } from './i18n'

export interface ExperienceItem {
  id: string
  role: string
  company: string
  period: string
  /** One bullet per line. */
  bullets: string
}
export interface EducationItem {
  id: string
  school: string
  degree: string
  period: string
}
export interface ResumeDoc {
  name: string
  title: string
  email: string
  phone: string
  location: string
  link: string
  summary: string
  experience: ExperienceItem[]
  education: EducationItem[]
  /** Comma-separated. */
  skills: string
}

export const uid = () => crypto.randomUUID()

export const EMPTY_DOC: ResumeDoc = {
  name: '',
  title: '',
  email: '',
  phone: '',
  location: '',
  link: '',
  summary: '',
  experience: [],
  education: [],
  skills: '',
}

/** Filled-in example so a first-time user sees what a finished page looks like. */
export const EXAMPLE_DOC: ResumeDoc = {
  name: 'Alex Morgan',
  title: 'Full Stack Developer',
  email: 'alex.morgan@example.com',
  phone: '+44 20 7946 0958',
  location: 'London, UK',
  link: 'github.com/alexmorgan',
  summary:
    'Full stack developer with 5 years of experience building web applications with Python, React and PostgreSQL. I turn messy product requirements into reliable, well-tested software.',
  experience: [
    {
      id: 'ex-1',
      role: 'Senior Software Engineer',
      company: 'Brightwave Analytics',
      period: '2022 – Present',
      bullets:
        'Built a Flask and React reporting platform used by 3,200 customers in 14 countries.\nCut average API response time by 45% with Redis caching and rewritten SQL queries.\nLed a team of 4 engineers through a migration to Docker-based services on AWS.',
    },
    {
      id: 'ex-2',
      role: 'Software Engineer',
      company: 'Northlane Digital',
      period: '2019 – 2022',
      bullets: 'Developed REST APIs in Python and Node.js for a client processing $2M in monthly orders.\nShipped a React component library adopted by 6 product teams.',
    },
  ],
  education: [{ id: 'ed-1', school: 'University of Leeds', degree: 'BSc Computer Science', period: '2015 – 2019' }],
  skills: 'Python, TypeScript, React, Flask, Node.js, PostgreSQL, Redis, Docker, AWS, Git',
}

export interface Completion {
  id: 'basics' | 'summary' | 'experience' | 'education' | 'skills'
  label: string
  done: boolean
}

/** What a recruiter expects to find. Drives the section checks and the completeness meter. */
export function completion(doc: ResumeDoc): Completion[] {
  return [
    { id: 'basics', label: 'Name, title and contact', done: !!(doc.name.trim() && doc.title.trim() && (doc.email.trim() || doc.phone.trim())) },
    { id: 'summary', label: 'Summary', done: doc.summary.trim().length >= 80 },
    { id: 'experience', label: 'At least one role with achievements', done: doc.experience.some((e) => e.role.trim() && splitBullets(e.bullets).length > 0) },
    { id: 'education', label: 'Education', done: doc.education.some((e) => e.degree.trim() || e.school.trim()) },
    { id: 'skills', label: 'Five or more skills', done: splitSkills(doc.skills).length >= 5 },
  ]
}

export const isEmptyDoc = (doc: ResumeDoc) => docToText(doc, 'en').replace(/[\s|]/g, '').length === 0

/** True when a bullet carries a measurable result: a percentage, money, or a number of two or more digits. */
export const isQuantified = (bullet: string) => /\d+\s*%|[$£€]\s?\d|\b\d{2,}\b|\b\d+x\b|\b\d+(?:[.,]\d+)?\s?(?:k|m|million|billion)\b/i.test(bullet)

export interface TemplateDef {
  id: 'classic' | 'modern' | 'executive' | 'sidebar'
  name: string
  description: string
  premium: boolean
}
export const TEMPLATES: TemplateDef[] = [
  { id: 'classic', name: 'Classic', description: 'Serif, centered header. Safest for ATS.', premium: false },
  { id: 'modern', name: 'Modern', description: 'Clean sans-serif with a coral accent.', premium: false },
  { id: 'executive', name: 'Executive', description: 'Bold header band for senior roles.', premium: true },
  { id: 'sidebar', name: 'Sidebar', description: 'Two columns with a skills rail.', premium: true },
]

export const SECTION_LABELS: Record<Lang, { summary: string; experience: string; education: string; skills: string }> = {
  en: { summary: 'Summary', experience: 'Experience', education: 'Education', skills: 'Skills' },
  es: { summary: 'Perfil', experience: 'Experiencia', education: 'Formación', skills: 'Habilidades' },
  fr: { summary: 'Profil', experience: 'Expérience', education: 'Formation', skills: 'Compétences' },
  de: { summary: 'Profil', experience: 'Berufserfahrung', education: 'Ausbildung', skills: 'Kenntnisse' },
}

export const splitSkills = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
export const splitBullets = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)

/** Plain text of the document, used for the ATS check on a draft and for copying. */
export function docToText(doc: ResumeDoc, lang: Lang): string {
  const L = SECTION_LABELS[lang]
  const out = [doc.name, doc.title, [doc.email, doc.phone, doc.location, doc.link].filter(Boolean).join(' | ')]
  if (doc.summary.trim()) out.push('', L.summary, doc.summary.trim())
  if (doc.experience.length) {
    out.push('', L.experience)
    for (const e of doc.experience) out.push(`${e.role}, ${e.company} (${e.period})`, ...splitBullets(e.bullets).map((b) => `- ${b}`))
  }
  if (doc.education.length) {
    out.push('', L.education)
    for (const e of doc.education) out.push(`${e.degree}, ${e.school} (${e.period})`)
  }
  if (doc.skills.trim()) out.push('', L.skills, doc.skills.trim())
  return out.join('\n')
}
