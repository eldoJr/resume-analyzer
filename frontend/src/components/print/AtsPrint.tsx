import type { AtsCheck, AtsResult, CheckStatus } from '../../lib/types'
import { PrintBrandHeader, PrintFooter } from './PrintBrand'
import { atsVerdict, printDate } from './printUtils'

const WORD: Record<CheckStatus, string> = { pass: 'Passed', warn: 'Needs attention', fail: 'Failed' }
const RANK: Record<CheckStatus, number> = { fail: 0, warn: 1, pass: 2 }

export function AtsPrint({ result, source }: { result: AtsResult; source: string }) {
  const sorted: AtsCheck[] = [...result.checks].sort((a, b) => RANK[a.status] - RANK[b.status])
  const count = (s: CheckStatus) => result.checks.filter((c) => c.status === s).length
  return (
    <article>
      <PrintBrandHeader kind="ATS readability check" date={printDate()} />
      <p className="pr-eyebrow">Resume</p>
      <h1 className="pr-title">{source}</h1>

      <div className="pr-score pr-keep">
        <span className="pr-score-num">{result.score}</span>
        <div>
          <p style={{ fontWeight: 600, fontSize: '11pt' }}>{atsVerdict(result.score)}</p>
          <p className="pr-muted">
            {count('pass')} passed · {count('warn')} need attention · {count('fail')} failed, out of {result.checks.length} checks on the extracted text.
          </p>
        </div>
      </div>

      <h2 className="pr-h">Checks, most urgent first</h2>
      <table className="pr-table">
        <thead>
          <tr>
            <th style={{ width: '26%' }}>Check</th>
            <th style={{ width: '16%' }}>Result</th>
            <th>Finding and fix</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((c) => (
            <tr key={c.id}>
              <th scope="row" style={{ fontWeight: 600 }}>
                {c.label}
              </th>
              <td>
                <span className={`pr-pill pr-${c.status}`}>{WORD[c.status]}</span>
              </td>
              <td>
                {c.detail}
                {c.status !== 'pass' && c.fix && <p style={{ marginTop: '2pt' }}>Fix: {c.fix}</p>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <PrintFooter>Checks read the plain text a parser extracts from your file. A high score means the content is easy to read, not that a specific employer will shortlist you.</PrintFooter>
    </article>
  )
}
