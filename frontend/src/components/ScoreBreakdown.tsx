import type { Analysis, ScoreComponent } from '../lib/types'

/** One fill per measure. The legend carries the names and numbers, so color is never the only cue. */
const FILLS = ['bg-hof', 'bg-pink', 'bg-babu', 'bg-[#717171]', 'bg-[#b0b0b0]']

const pointsOf = (c: ScoreComponent) => c.points ?? Math.round(c.score * c.weight * 10) / 10

function ContributionBar({ r }: { r: Analysis }) {
  const parts = r.breakdown.map((c, i) => ({ c, pts: pointsOf(c), fill: FILLS[i % FILLS.length] }))
  const total = parts.reduce((t, p) => t + p.pts, 0)
  const summary = parts.map((p) => `${p.c.label} ${p.pts.toFixed(1)} points`).join(', ')
  return (
    <div>
      <div role="img" aria-label={`Contribution to the overall score of ${r.overall}: ${summary}`} className="flex h-4 overflow-hidden rounded-pill bg-light">
        {parts.map((p) => (
          <span key={p.c.key} title={`${p.c.label}: ${p.pts.toFixed(1)}`} className={`${p.fill} h-full border-r border-white/70 last:border-r-0`} style={{ width: `${p.pts}%` }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-caption text-foggy tabular-nums" aria-hidden="true">
        <span>0</span>
        <span>
          {total.toFixed(1)} of 100 points earned
        </span>
        <span>100</span>
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {parts.map((p) => (
          <li key={p.c.key} className="flex items-center gap-2 text-caption">
            <span aria-hidden="true" className={`${p.fill} size-2.5 shrink-0 rounded-[3px]`} />
            <span className="min-w-0 flex-1 truncate">{p.c.label}</span>
            <span className="font-semibold tabular-nums">{p.pts.toFixed(1)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The overall score as its five parts: what each scored, how much it counts, and what it added. */
export function ScoreBreakdown({ r }: { r: Analysis }) {
  return (
    <div className="p-5 sm:p-8">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">How the {r.overall} adds up</h3>
        <p className="text-caption text-foggy">Overall = sum of (weight × score)</p>
      </div>
      <ContributionBar r={r} />
      <ul className="mt-6 flex flex-col gap-5">
        {r.breakdown.map((b) => (
          <li key={b.key}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{b.label}</span>
              <span className="flex items-baseline gap-2 text-caption tabular-nums">
                <span className="text-foggy">
                  {Math.round(b.weight * 100)}% × {b.score} =
                </span>
                <span className="w-12 text-right text-small font-semibold">{pointsOf(b).toFixed(1)} pts</span>
              </span>
            </div>
            <progress className="meter" value={b.score} max={100} aria-label={`${b.label} score`} />
            <p className="mt-1.5 text-caption text-foggy">{b.note}</p>
            {(b.method || b.inputs?.length || b.limits) && (
              <details className="group mt-1.5">
                <summary className="inline-flex cursor-pointer items-center gap-1 text-caption font-medium underline-offset-4 hover:underline">How this is calculated</summary>
                <div className="mt-2 rounded-small bg-light p-3 text-caption">
                  {b.method && <p className="text-foggy">{b.method}</p>}
                  {b.criteria && b.criteria.length > 0 && (
                    <table className="mt-2 w-full text-left">
                      <caption className="sr-only">What {b.label} checked</caption>
                      <tbody>
                        {b.criteria.map((c) => (
                          <tr key={c.label} className="border-t border-border/70 first:border-t-0">
                            <th scope="row" className="py-1 pr-3 font-normal">{c.label}<span className="block text-foggy">{c.detail}</span></th>
                            <td className="py-1 text-right font-semibold tabular-nums">{c.earned} / {c.possible}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {b.inputs && b.inputs.length > 0 && (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
                      {b.inputs.map((i) => (
                        <div key={i.label} className="contents">
                          <dt className="text-foggy">{i.label}</dt>
                          <dd className="font-medium tabular-nums">{i.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {b.limits && (
                    <p className="mt-2 border-t border-border/70 pt-2">
                      <span className="font-semibold">What this does not measure. </span>
                      <span className="text-foggy">{b.limits}</span>
                    </p>
                  )}
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
