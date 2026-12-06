import { Plus, Search } from 'lucide-react'
import { useDeferredValue, useId, useMemo, useState } from 'react'
import { ReportsTable } from '../components/ReportsTable'
import { ButtonLink, Card, PageHeader, Select } from '../components/ui'
import { inputClass } from '../components/styles'
import { cx } from '../lib/format'
import { useReports } from '../lib/reports'

type Sort = 'recent' | 'score-high' | 'score-low'

export function Reports() {
  const { reports } = useReports()
  const searchId = useId()
  const sortId = useId()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const q = useDeferredValue(query.trim().toLowerCase())

  const rows = useMemo(() => {
    const list = reports.filter((r) => !q || `${r.job.title} ${r.job.company} ${r.resumeFileName}`.toLowerCase().includes(q))
    return [...list].sort((a, b) =>
      sort === 'recent' ? b.createdAt.localeCompare(a.createdAt) : sort === 'score-high' ? b.overall - a.overall : a.overall - b.overall,
    )
  }, [reports, q, sort])

  const best = reports.length ? Math.max(...reports.map((r) => r.overall)) : 0

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Reports"
        title="Your analyses"
        description="Every report from this session. Reports are kept in memory only and clear when you close the tab."
        actions={
          <ButtonLink to="/analyze">
            <Plus size={16} aria-hidden="true" />
            New analysis
          </ButtonLink>
        }
      />

      <dl className="grid grid-cols-3 overflow-hidden rounded-card border border-border">
        {[
          ['Reports', reports.length],
          ['Best score', best],
          ['Roles above 65', reports.filter((r) => r.overall >= 65).length],
        ].map(([k, v]) => (
          <div key={k} className="border-l border-border p-5 first:border-l-0">
            <dt className="text-caption text-foggy">{k}</dt>
            <dd className="mt-0.5 text-heading-2 font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <Card as="div">
        <search className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <label htmlFor={searchId} className="sr-only">
            Search reports
          </label>
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foggy" aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              name="q"
              placeholder="Search by role, company or file"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={cx(inputClass, 'h-10 rounded-pill py-0 pl-9')}
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor={sortId} className="text-caption text-foggy">
              Sort
            </label>
            <Select id={sortId} value={sort} onChange={(e) => setSort(e.target.value as Sort)} compact>
              <option value="recent">Most recent</option>
              <option value="score-high">Highest score</option>
              <option value="score-low">Lowest score</option>
            </Select>
          </div>
        </search>
        <div className="p-2" aria-live="polite">
          <ReportsTable reports={rows} caption="All reports" />
        </div>
      </Card>
    </div>
  )
}
