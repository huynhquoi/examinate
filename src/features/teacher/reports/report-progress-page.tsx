import { formatDay } from '../classes/class-dates'
import { NO_DATA, orNoData } from './report-format'
import { ReportScoreChart } from './report-score-chart'
import { ReportSection, ReportTile } from './report-section'
import type { ReportData } from './report-types'

function SectionComparison({ entry, final }: Pick<ReportData, 'entry' | 'final'>) {
  if (entry.listening === null || entry.reading === null || final === null) return null
  const rows = [
    ['Nghe', entry.listening, final.listening],
    ['Đọc', entry.reading, final.reading],
  ] as const
  return (
    <>
      <h3 className="report-subtitle">Nghe và Đọc, đầu kỳ và cuối kỳ</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Kỹ năng</th>
            <th className="report-number">Đầu vào</th>
            <th className="report-number">Đầu ra</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, before, after]) => (
            <tr key={label}>
              <td>{label}</td>
              <td className="report-number">{before}</td>
              <td className="report-number">{after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function ReportProgressPage({ data }: { data: ReportData }) {
  const { trend, target_total: target, recent_count: recent } = data
  const parts = data.parts.filter((p) => p.answered + p.skipped > 0)

  return (
    <ReportSection title="2. Tiến bộ">
      <h3 className="report-subtitle">Điểm các bài thi thử cả đề</h3>
      {trend.length === 0 ? (
        <p>{NO_DATA}: chưa nộp bài thi thử cả đề nào trong kỳ.</p>
      ) : (
        <figure className="report-chart">
          <ReportScoreChart trend={trend} target={target} />
          <figcaption className="report-muted">
            Đường cam: tổng điểm từng bài, theo ngày nộp.{target !== null && ` Đường xanh nét đứt: mục tiêu ${target}.`}
          </figcaption>
        </figure>
      )}
      <div className="report-tiles report-tiles-3">
        <ReportTile label="Cao nhất" value={orNoData(data.best)} />
        <ReportTile label="Trung bình" value={orNoData(data.average)} />
        <ReportTile
          label="Trung bình 3 bài gần nhất"
          value={orNoData(data.recent_average)}
          note={recent > 0 && recent < 3 ? `Mới có ${recent} bài` : null}
        />
      </div>

      <SectionComparison entry={data.entry} final={data.final} />

      <h3 className="report-subtitle">
        Tỷ lệ đúng theo Part trong cả kỳ, {formatDay(data.period.from)} – {formatDay(data.period.to)}
      </h3>
      {parts.length === 0 ? (
        <p>{NO_DATA}</p>
      ) : (
        <>
          <table className="report-table">
            <thead>
              <tr>
                <th>Part</th>
                <th className="report-number">Đúng / đã trả lời</th>
                <th className="report-number">Bỏ trống</th>
                <th className="report-number">Tỷ lệ đúng</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.part}>
                  <td>Part {p.part}</td>
                  <td className="report-number">
                    {p.correct}/{p.answered}
                  </td>
                  <td className="report-number">{p.skipped}</td>
                  <td className="report-number">{p.answered === 0 ? NO_DATA : `${Math.round((p.correct / p.answered) * 100)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="report-muted">
            Tính trên mọi bài thi thử nộp trong kỳ. Tỷ lệ đúng = số câu đúng chia cho số câu đã trả lời, không tính câu bỏ trống.
          </p>
        </>
      )}
    </ReportSection>
  )
}
