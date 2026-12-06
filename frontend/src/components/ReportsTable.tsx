import { ChevronRight, FileText } from 'lucide-react'
import { useNavigate } from 'react-router'
import { scoreLabel } from '../lib/score'
import { formatDate } from '../lib/format'
import type { Analysis } from '../lib/types'
import { Badge } from './ui'
import { scoreTone } from './styles'

/**
 * Semantic table that stacks into cards in narrow containers (see modern-web-guidance "responsive-table").
 * Rows open the report on click; the job title is also a real link for keyboard and screen reader users.
 */
export function ReportsTable({ reports, caption }: { reports: Analysis[]; caption: string }) {
  const navigate = useNavigate()
  if (!reports.length) {
    return <p className="px-3 py-10 text-center text-foggy">No reports match.</p>
  }
  return (
    <div className="@container">
      <table className="w-full border-separate border-spacing-0 text-left">
        <caption className="sr-only">{caption}</caption>
        <thead className="hidden text-caption text-foggy @2xl:table-header-group">
          <tr>
            <th scope="col" className="px-3 pb-2 font-medium">Role</th>
            <th scope="col" className="px-3 pb-2 font-medium">Resume</th>
            <th scope="col" className="px-3 pb-2 font-medium">Date</th>
            <th scope="col" className="px-3 pb-2 text-right font-medium">Score</th>
            <th scope="col" className="w-8 pb-2"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr
              key={r.id}
              onClick={() => navigate(`/reports/${r.id}`)}
              className="group grid cursor-pointer grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-small border-t border-border px-3 py-3 transition-colors first:border-t-0 hover:bg-light @2xl:table-row @2xl:p-0"
            >
              <th scope="row" className="min-w-0 font-normal @2xl:border-t @2xl:border-border @2xl:px-3 @2xl:py-3 group-first:@2xl:border-t-0">
                <a
                  href={`/reports/${r.id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    navigate(`/reports/${r.id}`)
                  }}
                  className="block truncate font-medium hover:underline"
                >
                  {r.job.title}
                </a>
                <span className="block truncate text-caption text-foggy">{r.job.company}</span>
              </th>
              <td className="col-start-1 row-start-2 min-w-0 text-caption text-foggy @2xl:border-t @2xl:border-border @2xl:px-3 @2xl:py-3 group-first:@2xl:border-t-0">
                <span className="flex items-center gap-1.5 truncate">
                  <FileText size={13} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{r.resumeFileName}</span>
                  <span className="@2xl:hidden"> · {formatDate(r.createdAt)}</span>
                </span>
              </td>
              <td className="hidden text-caption whitespace-nowrap text-foggy @2xl:table-cell @2xl:border-t @2xl:border-border @2xl:px-3 @2xl:py-3 group-first:@2xl:border-t-0">
                {formatDate(r.createdAt)}
              </td>
              <td className="col-start-2 row-span-2 row-start-1 self-center text-right @2xl:border-t @2xl:border-border @2xl:px-3 @2xl:py-3 group-first:@2xl:border-t-0">
                <span className="inline-flex items-center gap-2">
                  <Badge tone={scoreTone(r.overall)} className="hidden @md:inline-flex">
                    {scoreLabel(r.overall)}
                  </Badge>
                  <span className="w-7 text-right font-semibold tabular-nums">{r.overall}</span>
                </span>
              </td>
              <td className="hidden w-8 text-foggy @2xl:table-cell @2xl:border-t @2xl:border-border @2xl:py-3 group-first:@2xl:border-t-0">
                <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
