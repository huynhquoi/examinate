import type { VocabEntry } from '@/features/result/explanation-parse'
import type { VocabWordDetail } from './vocab-types'

// Books store the IPA with its slashes; the display adds its own.
const bareIpa = (ipa: string | null) => ipa?.trim().replace(/^\/|\/$/g, '') || undefined

export const toVocabEntry = (word: string, d: VocabWordDetail): VocabEntry => ({
  word,
  pos: d.pos ?? undefined,
  level: d.level ?? undefined,
  ipaUs: bareIpa(d.ipaUs),
  ipaUk: bareIpa(d.ipaUk),
  meaning: d.meaning,
  example: d.example ?? undefined,
  exampleVi: d.exampleVi ?? undefined,
  collocations: d.collocations ? [d.collocations] : undefined,
  synonyms: d.synonyms ?? undefined,
  antonyms: d.antonyms ?? undefined,
  family: d.family ?? undefined,
  tip: d.tip ?? undefined,
})
