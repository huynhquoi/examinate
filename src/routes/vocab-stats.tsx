import { VocabStatsView } from '@/features/vocab/components/vocab-stats-view'
import { useVocabLayout } from '@/features/vocab/vocab-layout-context'

export function VocabStatsPage() {
  const { stats } = useVocabLayout()
  return <VocabStatsView state={stats} />
}
