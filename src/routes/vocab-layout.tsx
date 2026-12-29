import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { VocabReviewBanner } from '@/features/vocab/components/vocab-review-banner'
import { VocabSectionHeader, type VocabTab } from '@/features/vocab/components/vocab-section-header'
import { useVocabDecks } from '@/features/vocab/use-vocab-decks'
import { useVocabStats } from '@/features/vocab/use-vocab-stats'
import type { VocabLayoutContext } from '@/features/vocab/vocab-layout-context'

const TABS: VocabTab[] = [
  { label: 'Từ vựng', path: '/vocab' },
  { label: 'Flashcard', path: '/vocab/flashcard' },
  { label: 'Sổ có sẵn', path: '/vocab/books' },
  { label: 'Thống kê', path: '/vocab/stats' },
]

const BOOKS_TAB = TABS.findIndex((t) => t.path === '/vocab/books')

export function VocabLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const decks = useVocabDecks()
  const stats = useVocabStats()
  const { reload: reloadStats } = stats
  const { reload: reloadDecks } = decks

  const reviewing = pathname.startsWith('/vocab/review')
  const inBooks = pathname.startsWith('/vocab/books') || (reviewing && params.has('book'))
  const active = inBooks ? BOOKS_TAB : reviewing ? 1 : Math.max(0, TABS.findIndex((t) => t.path === pathname.replace(/\/$/, '')))
  // Inside one book (and in any session) the tiles and the banner only push the work off screen.
  const focused = reviewing || pathname.startsWith('/vocab/books/')
  const grading = reviewing || pathname.endsWith('/learn')
  const snapshot = stats.state.status === 'ready' ? stats.state.stats : null

  // Coming back from a review or learn session: its grades changed every count shown here.
  const wasGrading = useRef(false)
  useEffect(() => {
    if (grading) wasGrading.current = true
    else if (wasGrading.current) {
      wasGrading.current = false
      reloadStats()
      reloadDecks()
    }
  }, [grading, reloadStats, reloadDecks])

  const context: VocabLayoutContext = { stats: stats.state, decks: decks.state, reloadStats, reloadDecks }

  return (
    <div className="w-full space-y-4">
      <VocabSectionHeader tabs={TABS} active={active} onChange={(path) => navigate(path)} stats={snapshot} showTiles={!focused} />
      {!focused && active !== 1 && <VocabReviewBanner due={snapshot === null ? null : snapshot.due} />}
      <Outlet context={context} />
    </div>
  )
}
