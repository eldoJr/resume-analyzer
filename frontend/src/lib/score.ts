/** Wording for a 0-100 match score. Presentation only; the score itself always comes from the API. */
export function scoreLabel(score: number) {
  if (score >= 80) return 'Strong match'
  if (score >= 65) return 'Good match'
  if (score >= 50) return 'Partial match'
  return 'Low match'
}
