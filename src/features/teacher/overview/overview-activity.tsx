import { ACTIVITIES, dayLabel, totalOf } from './activity-series'
import { OverviewActivityChart } from './overview-activity-chart'
import type { ActivityDay } from './use-learning-activity'

// sr-only sits on a wrapper: a table ignores the 1px width and would widen the page.
export function OverviewActivity({ days }: { days: ActivityDay[] }) {
  if (ACTIVITIES.every(({ key }) => totalOf(days, key) === 0)) {
    return <p className="text-muted-foreground text-sm">Chưa có hoạt động nào trong {days.length} ngày qua.</p>
  }
  return (
    <>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {ACTIVITIES.map(({ key, label }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: `var(--activity-${key})` }} />
            {label}
          </li>
        ))}
      </ul>
      <OverviewActivityChart days={days} />
      <div className="sr-only">
        <table>
          <caption>Hoạt động học tập từng ngày</caption>
          <thead>
            <tr>
              <th scope="col">Ngày</th>
              {ACTIVITIES.map(({ key, label }) => (
                <th key={key} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.day}>
                <th scope="row">{dayLabel(day.day)}</th>
                {ACTIVITIES.map(({ key }) => (
                  <td key={key}>{day[key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted-foreground mt-3 text-xs">
        Mỗi ngày đếm: bài Thi thử đã nộp, phiên Luyện tập có kiểm tra đáp án, lượt Nghe điền từ đã nộp, học viên có ôn
        Flashcard. Không tính giáo viên.
      </p>
    </>
  )
}
