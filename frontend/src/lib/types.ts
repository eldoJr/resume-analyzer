export type ScoreKey = 'skills' | 'semantic' | 'experience' | 'keywords' | 'structure'

export interface ScoreComponent {
  key: ScoreKey
  label: string
  /** Weight in the overall score, 0 to 1. */
  weight: number
  /** 0 to 100. */
  score: number
  /** One-line explanation of how this number was reached. */
  note: string
  /** score x weight: this measure's share of the overall score. Absent on reports saved before it existed. */
  points?: number
  /** Plain-language description of the calculation. */
  method?: string
  /** The numbers the calculation used. */
  inputs?: { label: string; value: string }[]
  /** What this score does not measure. */
  limits?: string
  /** The separate criteria a score is made of, when it has a few (structure, experience). */
  criteria?: { label: string; earned: number; possible: number; detail: string }[]
}

export type SkillCategory = 'technical' | 'tool' | 'soft'
export type Importance = 'required' | 'preferred'

export interface SkillEvidence {
  line: string
  section: string
  /** The role or project the line belongs to. */
  entry?: string | null
}
export interface NearMatch {
  line: string
  section: string
  why: string
}
export interface SkillMatch {
  name: string
  category: SkillCategory
  importance: Importance
  /** "demonstrated": used in a role or project. "listed": only in a skills list. Absent for missing skills. */
  proof?: 'demonstrated' | 'listed' | null
  impliedBy?: string | null
  evidence?: SkillEvidence[]
  points?: number | null
  possible?: number | null
  /** Why this skill earned what it did. */
  explanation?: string | null
  /** For skills not found: every spelling that was searched for. */
  searched?: string[]
  /** For skills not found: resume lines that share a word, so a person can judge. */
  nearMatches?: NearMatch[]
  relatedShown?: string[]
}

export interface KeywordHit {
  term: string
  jobCount: number
  resumeCount: number
  /** The resume line where the term appears. */
  evidence?: string | null
  searched?: string | null
  /** Appears only once in the job description. */
  lowSignal?: boolean
}

export interface SectionCheck {
  name: string
  present: boolean
  /** The heading or line that was recognised. */
  evidence?: string | null
  /** Optional sections are shown but do not change the structure score. */
  optional?: boolean
}

export type Priority = 'high' | 'medium' | 'low'

export interface Recommendation {
  id: string
  priority: Priority
  area: string
  title: string
  detail: string
  /** The sentence in the job description that this recommendation responds to. */
  jobQuote?: string | null
  /** The line in the resume it refers to. */
  resumeLine?: string | null
  /** Rough points this could add to the overall score. */
  estimatedGain?: number | null
}
export interface WorkItem {
  kind: 'professional' | 'internship' | 'project' | 'volunteering'
  label: string
  title: string
  dates?: string | null
  years?: number | null
  skills: string[]
  counts: string
  relevant: boolean
}
export interface ExperienceDetail {
  relevance: number
  yearsFound: number | null
  yearsRelevant: number | null
  yearsAsked: number | null
  yearsFactor: number
  ranges: { text: string; years: number; relevant: boolean }[]
  requiredSkills: { name: string; status: 'demonstrated' | 'listed' | 'missing'; shownIn?: string[] }[]
  workItems?: WorkItem[]
  policy?: string[]
  reasons: string[]
}

export interface JobInput {
  title: string
  company: string
  description: string
}

export interface Analysis {
  id: string
  createdAt: string
  resumeFileName: string
  job: JobInput
  overall: number
  breakdown: ScoreComponent[]
  skills: { matched: SkillMatch[]; missing: SkillMatch[]; additional: string[] }
  keywords: KeywordHit[]
  sections: SectionCheck[]
  strengths: string[]
  gaps: string[]
  recommendations: Recommendation[]
  resumeText: string
  stats: { words: number; quantifiedBullets: number; yearsFound: number | null; yearsRequired: number | null }
  /** Absent on reports saved before experience details existed. */
  experience?: ExperienceDetail | null
  quantifiedLines?: string[]
  unquantifiedLines?: string[]
}

// ---------- Shapes returned by the API (see backend/api/schemas.py) ----------
export type CheckStatus = 'pass' | 'warn' | 'fail'
export interface AtsCheck {
  id: string
  label: string
  status: CheckStatus
  detail: string
  fix?: string | null
}
export interface AtsResult {
  score: number
  checks: AtsCheck[]
}
export interface JobInsight {
  seniority: string
  years: number | null
  workMode: string
  required: SkillMatch[]
  preferred: SkillMatch[]
  keywords: string[]
  responsibilities: string[]
  words: number
}
export interface TailorPlan {
  summary: string
  addSkills: SkillMatch[]
  keywordGaps: string[]
  bullets: { original: string; suggestion: string }[]
}
export type Tone = 'formal' | 'friendly'
export interface ScoringRow {
  key: ScoreKey
  label: string
  how: string
  weight: number
}
