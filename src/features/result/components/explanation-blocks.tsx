import { Languages, Lightbulb } from 'lucide-react'
import { vocabBlockProps } from '@/features/vocab/capture/vocab-zone'
import { cn } from '@/lib/utils'
import type { ExplLine } from '../explanation-parse'

type BoxProps = { lines: ExplLine[]; evidence: string[]; note?: string | null }

export function ExplanationBox({ lines, evidence, note }: BoxProps) {
  if (lines.length === 0 && evidence.length === 0) return null
  return (
    <section className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm leading-relaxed text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-50">
      <h4 className="mb-1 flex items-center gap-1.5 font-semibold">
        <Lightbulb className="size-4 text-sky-700 dark:text-sky-300" aria-hidden />
        Giải thích
        {note && <span className="text-sm font-normal text-sky-800 dark:text-sky-200">({note})</span>}
      </h4>
      <div className="space-y-1">
        {lines.map((l, i) => (
          <p key={i} {...vocabBlockProps} className={cn('whitespace-pre-line', l.kind === 'answer' && 'font-medium')}>
            {l.text}
          </p>
        ))}
        {evidence.map((text, i) => (
          <blockquote key={i} className="mt-1.5 border-l-2 border-sky-400 pl-2.5 dark:border-sky-500">
            <span className="block text-sm font-semibold text-sky-800 dark:text-sky-200">Căn cứ</span>
            <span {...vocabBlockProps} className="italic">
              {text}
            </span>
          </blockquote>
        ))}
      </div>
    </section>
  )
}

type TranslationProps = { items: { label?: string; text: string }[] }

export function TranslationBlock({ items }: TranslationProps) {
  if (items.length === 0) return null
  return (
    <details className="border-border bg-card group rounded-xl border text-sm">
      <summary className="hover:bg-accent/50 flex cursor-pointer list-none items-center gap-1.5 rounded-xl p-2.5 font-medium">
        <Languages className="text-muted-foreground size-4" aria-hidden />
        Bản dịch
      </summary>
      <div className="border-border space-y-2 border-t p-3 leading-relaxed">
        {items.map((item, i) => (
          <div key={i}>
            {item.label && <p className="text-muted-foreground mb-0.5 text-sm font-medium">{item.label}</p>}
            <p {...vocabBlockProps} className="whitespace-pre-line">
              {item.text}
            </p>
          </div>
        ))}
      </div>
    </details>
  )
}
