import { apiCall } from './http'
import type { Lang } from './i18n'
import type { Analysis, AtsResult, JobInput, JobInsight, ScoringRow, TailorPlan, Tone } from './types'
export interface UploadResult {
  file_type: 'pdf' | 'docx'
  pages: number | null
  char_count: number
  word_count: number
  needs_ocr: boolean
  preview: string
  text: string
}

export const ALLOWED_EXTENSIONS = ['.pdf', '.docx']
export const MAX_UPLOAD_MB = 5

/** Quick client-side check for a faster error. The server validates again. */
export function validateFile(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return 'Unsupported file type. Please upload a PDF or DOCX file.'
  }
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
    return `File is too large. The maximum size is ${MAX_UPLOAD_MB} MB.`
  }
  return null
}

export async function uploadResume(file: File): Promise<UploadResult> {
  const body = new FormData()
  body.append('file', file)

  let res: Response
  try {
    res = await fetch('/api/upload', { method: 'POST', body })
  } catch {
    throw new Error('Could not reach the server. Please check your connection and try again.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'Upload failed. Please try again.')
  }
  return res.json()
}

export async function checkHealth(): Promise<boolean> {
  const res = await fetch('/api/health')
  if (!res.ok) throw new Error('Server unavailable')
  return true
}

// ---------- Analysis endpoints. Every call throws an Error with a message that is safe to show. ----------
export const analyzeOnServer = (resumeText: string, resumeFileName: string, job: JobInput) =>
  apiCall<Analysis>('POST', '/api/analyze', { resumeText, resumeFileName, job })
export const checkAts = (resumeText: string) => apiCall<AtsResult>('POST', '/api/ats', { resumeText })
export const analyzeJobText = (description: string) => apiCall<JobInsight>('POST', '/api/job/analyze', { description })
export const getTailorPlan = (report: Analysis) => apiCall<TailorPlan>('POST', '/api/optimize/plan', report)
export const getCoverLetterTemplate = (report: Analysis, o: { language: Lang; tone: Tone; name: string; extra: string }) =>
  apiCall<{ letter: string }>('POST', '/api/cover-letter/template', { report, ...o }).then((r) => r.letter)
export const suggestSummaryText = (title: string, skills: string, company: string | null) =>
  apiCall<{ summary: string }>('POST', '/api/builder/summary', { title, skills, company }).then((r) => r.summary)
export const strengthenBullets = (bullets: string[]) => apiCall<{ bullets: string[] }>('POST', '/api/builder/strengthen', { bullets }).then((r) => r.bullets)
export const getScoring = () => apiCall<{ weights: ScoringRow[] }>('GET', '/api/scoring').then((r) => r.weights)
