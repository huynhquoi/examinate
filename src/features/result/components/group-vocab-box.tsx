import { BookOpen, Check, Loader2, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { canSpeak, speakWord } from '@/features/vocab/speak-word'
import { vocabBlockProps } from '@/features/vocab/capture/vocab-zone'
import type { GroupVocabEntry } from '../explanation-parse'
import { useSaveVocabEntries, type SaveStatus } from '../use-save-vocab-entries'

type Props = { entries: GroupVocabEntry[]; examId: string; groupId: string; canSave: boolean }

const keyOf = (w: string) => w.trim().toLowerCase()

function SaveButton({ status, onSave }: { status: SaveStatus | undefined; onSave: () => void }) {
  if (status?.state === 'saved') {
    return (
      <span className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="size-4" aria-hidden /> Đã lưu
      </span>
    )
  }
  if (status?.state === 'exists') return <span className="text-muted-foreground text-sm">Đã có trong sổ</span>
  const saving = status?.state === 'saving'
  return (
    <Button type="button" size="xs" variant="outline" onClick={onSave} disabled={saving}>
      {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {saving ? 'Đang lưu…' : 'Lưu'}
    </Button>
  )
}

function Labeled({ label, text }: { label: string; text: string }) {
  return (
    <p className="text-muted-foreground text-sm">
      <span className="font-semibold">{label}: </span>
      <span {...vocabBlockProps}>{text}</span>
    </p>
  )
}

function WordCard({ entry, status, canSave, onSave }: { entry: GroupVocabEntry; status?: SaveStatus; canSave: boolean; onSave: () => void }) {
  const ipaSame = entry.ipaUs !== undefined && entry.ipaUs === entry.ipaUk
  return (
    <li className="border-border bg-card min-w-0 space-y-1 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <strong {...vocabBlockProps} className="text-base break-words">
          {entry.word}
        </strong>
        {entry.pos && <span className="text-muted-foreground italic">({entry.pos})</span>}
        {entry.level && (
          <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sm font-semibold text-sky-900 dark:bg-sky-900/60 dark:text-sky-100">
            {entry.level}
          </span>
        )}
        {entry.note && <span className="text-muted-foreground text-sm">({entry.note})</span>}
        {canSpeak() && (
          <Button type="button" size="icon-xs" variant="ghost" aria-label={`Đọc từ ${entry.word}`} onClick={() => speakWord(entry.word)}>
            <Volume2 aria-hidden />
          </Button>
        )}
        {canSave && (
          <div className="ml-auto">
            <SaveButton status={status} onSave={onSave} />
          </div>
        )}
      </div>
      {entry.ipaUs !== undefined && (
        <p className="text-muted-foreground text-sm">
          {ipaSame ? (
            <span>/{entry.ipaUs}/</span>
          ) : (
            <>
              <span className="font-semibold">US</span> /{entry.ipaUs}/ <span className="ml-2 font-semibold">UK</span> /{entry.ipaUk}/
            </>
          )}
        </p>
      )}
      <p {...vocabBlockProps} className="font-medium">
        {entry.meaning}
      </p>
      {entry.example && (
        <blockquote className="border-border border-l-2 pl-2.5">
          <p {...vocabBlockProps} className="italic">
            “{entry.example}”
          </p>
          {entry.exampleVi && (
            <p {...vocabBlockProps} className="text-muted-foreground text-sm">
              {entry.exampleVi}
            </p>
          )}
        </blockquote>
      )}
      {entry.collocations && entry.collocations.length > 0 && (
        <p className="text-sm">
          <span className="font-semibold text-amber-800 dark:text-amber-300">Cụm: </span>
          <span {...vocabBlockProps}>{entry.collocations.join(' · ')}</span>
        </p>
      )}
      {entry.synonyms && <Labeled label="Đồng nghĩa" text={entry.synonyms} />}
      {entry.antonyms && <Labeled label="Trái nghĩa" text={entry.antonyms} />}
      {entry.family && <Labeled label="Họ từ" text={entry.family} />}
      {entry.tip && <Labeled label="Mẹo TOEIC" text={entry.tip} />}
      {entry.rest?.map((line, i) => <p key={i} {...vocabBlockProps} className="text-muted-foreground text-sm">{line}</p>)}
      {status?.state === 'error' && (
        <p role="alert" className="text-destructive text-sm">
          {status.message}
        </p>
      )}
    </li>
  )
}

export function GroupVocabBox({ entries, examId, groupId, canSave }: Props) {
  const { status, summary, busy, saveOne, saveAll } = useSaveVocabEntries(examId, groupId)
  if (entries.length === 0) return null
  const pending = entries.filter((e) => {
    const s = status[keyOf(e.word)]?.state
    return s !== 'saved' && s !== 'exists'
  }).length

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold text-amber-950 dark:text-amber-100">
          <BookOpen className="size-4 text-amber-700 dark:text-amber-300" aria-hidden />
          Từ vựng nên học ({entries.length})
        </h4>
        {canSave && (
          <Button type="button" size="sm" className="ml-auto" disabled={busy || pending === 0} onClick={() => void saveAll(entries)}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Lưu tất cả ({pending})
          </Button>
        )}
      </div>
      {summary && (
        <p role="status" className="mb-2 text-sm font-medium text-amber-950 dark:text-amber-100">
          {summary}
        </p>
      )}
      <ul className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
        {entries.map((e) => (
          <WordCard key={keyOf(e.word)} entry={e} canSave={canSave} status={status[keyOf(e.word)]} onSave={() => void saveOne(e)} />
        ))}
      </ul>
    </section>
  )
}
