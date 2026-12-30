import type { ReactNode } from 'react'

export function ReportSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="report-section">
      <h2 className="report-section-title">{title}</h2>
      {children}
    </section>
  )
}

export function ReportTile({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="report-tile">
      <p className="report-muted">{label}</p>
      <p className={/\d/.test(value) ? 'report-tile-value' : 'report-tile-empty'}>{value}</p>
      {note && <p className="report-muted">{note}</p>}
    </div>
  )
}
