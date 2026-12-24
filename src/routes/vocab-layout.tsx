import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { VocabReviewBanner } from '@/features/vocab/components/vocab-review-banner'
import { VocabSectionHeader, type VocabTab } from '@/features/vocab/components/vocab-section-header'
import { useVocabDecks } from '@/features/vocab/use-vocab-decks'
import { useVocabStats } from '@/features/vocab/use-vocab-stats'
import type { VocabLayoutContext } from '@/features/vocab/vocab-layout-context'

const TABS: VocabTab[] = [
  { label: 'Từ vựng', path: '/vocab' },
  { label: 'Flashcard', path: '/vocab/flashcard' },
  { label: 'Thống kê', path: '/vocab/stats' },
]

export function VocabLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const decks = useVocabDecks()
  const stats = useVocabStats()
  const { reload: reloadStats } = stats
  const { reload: reloadDecks } = decks

  const reviewing = pathname.startsWith('/vocab/review')
  const active = reviewing ? 1 : Math.max(0, TABS.findIndex((t) => t.path === pathname.replace(/\/$/, '')))
  const snapshot = stats.state.status === 'ready' ? stats.state.stats : null

  // Coming back from a review session: its grades changed every count shown here.
  const wasReviewing = useRef(false)
  useEffect(() => {
    if (reviewing) wasReviewing.current = true
    else if (wasReviewing.current) {
      wasReviewing.current = false
      reloadStats()
      reloadDecks()
    }
  }, [reviewing, reloadStats, reloadDecks])

  const context: VocabLayoutContext = { stats: stats.state, decks: decks.state, reloadStats, reloadDecks }

  return (
    <div className="w-full space-y-4">
      <VocabSectionHeader tabs={TABS} active={active} onChange={(path) => navigate(path)} stats={snapshot} showTiles={!reviewing} />
      {!reviewing && active !== 1 && <VocabReviewBanner due={snapshot === null ? null : snapshot.due} />}
      <Outlet context={context} />
    </div>
  )
}
