import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { TabBar } from '@/components/tab-bar'

const TABS = [
  { label: 'Theo đề', path: '/dictation' },
  { label: 'Theo Part', path: '/dictation/parts' },
  { label: 'Lịch sử', path: '/dictation/history' },
]

export function DictationSectionLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const active = Math.max(
    0,
    TABS.findIndex((t) => t.path === pathname.replace(/\/$/, '')),
  )

  return (
    <div className="w-full space-y-4">
      <h1 className="text-xl font-bold">Luyện nghe điền từ</h1>
      <TabBar
        label="Khu luyện nghe"
        tabs={TABS.map((t) => t.label)}
        active={active}
        onChange={(i) => navigate(TABS[i].path)}
      />
      <Outlet />
    </div>
  )
}
