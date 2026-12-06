import { FileSearch } from 'lucide-react'
import type { Analysis } from '../lib/types'
import { formatDate } from '../lib/format'
import { ButtonLink, Card, Field, Select } from './ui'

export function ReportSelect({ id, label, value, onChange, reports, hint }: { id: string; label: string; value: string; onChange: (id: string) => void; reports: Analysis[]; hint?: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select id={id} name={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {reports.map((r) => (
          <option key={r.id} value={r.id}>
            {r.job.title}
            {r.job.company ? ` · ${r.job.company}` : ''} · {r.overall}% · {formatDate(r.createdAt)}
          </option>
        ))}
      </Select>
    </Field>
  )
}

export function NeedsReport({ count = 1 }: { count?: number }) {
  return (
    <Card as="div" className="grid place-items-center gap-3 p-10 text-center">
      <FileSearch size={28} className="text-foggy" aria-hidden="true" />
      <p className="font-semibold">{count > 1 ? `You need at least ${count} reports for this.` : 'You need a report first.'}</p>
      <p className="max-w-[44ch] text-foggy">Run an analysis with your resume and a job description. This page then works from that result.</p>
      <ButtonLink to="/analyze">New analysis</ButtonLink>
    </Card>
  )
}
