import type { VocabDeck } from '../vocab-types'

type Props = {
  id: string
  decks: Pick<VocabDeck, 'id' | 'name'>[] | null
  value: string | null
  onChange: (deckId: string | null) => void
  disabled?: boolean
}

const NONE = ''

export function VocabDeckSelect({ id, decks, value, onChange, disabled }: Props) {
  return (
    <select
      id={id}
      value={value ?? NONE}
      onChange={(e) => onChange(e.target.value === NONE ? null : e.target.value)}
      disabled={disabled || decks === null}
      className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
    >
      <option value={NONE}>Chưa phân loại</option>
      {(decks ?? []).map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  )
}
