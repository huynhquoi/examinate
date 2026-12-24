import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { DictationSectionHeader } from '@/features/dictation/components/dictation-section-header'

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
      <DictationSectionHeader tabs={TABS} active={active} onChange={(path) => navigate(path)} />
      <Outlet />
    </div>
  )
}
