import { TabBar } from '@/components/tab-bar'

type Props = {
  onOpenHistory: () => void
}

export function DictationTabBar({ onOpenHistory }: Props) {
  return (
    <TabBar
      label="Khu luyện nghe"
      tabs={['Luyện nghe', 'Lịch sử']}
      active={0}
      onChange={(i) => {
        if (i === 1) onOpenHistory()
      }}
    />
  )
}
