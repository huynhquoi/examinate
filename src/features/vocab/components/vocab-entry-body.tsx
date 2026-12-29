import type { VocabEntry } from '@/features/result/explanation-parse'
import { vocabBlockProps } from '../capture/vocab-zone'

function Labeled({ label, text }: { label: string; text: string }) {
  return (
    <p className="text-muted-foreground text-sm">
      <span className="font-semibold">{label}: </span>
      <span {...vocabBlockProps}>{text}</span>
    </p>
  )
}

export function VocabIpaLine({ ipaUs, ipaUk }: Pick<VocabEntry, 'ipaUs' | 'ipaUk'>) {
  if (ipaUs === undefined && ipaUk === undefined) return null
  if (ipaUs === undefined || ipaUk === undefined || ipaUs === ipaUk) {
    return <p className="text-muted-foreground text-sm">/{ipaUs ?? ipaUk}/</p>
  }
  return (
    <p className="text-muted-foreground text-sm">
      <span className="font-semibold">US</span> /{ipaUs}/ <span className="ml-2 font-semibold">UK</span> /{ipaUk}/
    </p>
  )
}

export function VocabEntryBody({ entry }: { entry: VocabEntry }) {
  return (
    <>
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
    </>
  )
}
