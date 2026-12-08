import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

const SHELF_SIZE = 10
// Bounds the per-tag RPC fan-out; tags past this stay reachable through the hub filter.
const MAX_TAG_SHELVES = 20

type Tag = { id: string; name: string }

type HubRow = {
  id: string
  title: string
  tags: Tag[]
  parts: number[]
  has_listening: boolean
  question_count: number
  total_count: number
}

export type HomeShelf = {
  tag: Tag | null
  total: number
  exams: {
    id: string
    title: string
    tags: Tag[]
    parts: number[]
    hasListening: boolean
    questionCount: number
  }[]
}

// practice_hub_page is the same is_disabled-gated query the hub uses.
async function loadShelf(admin: SupabaseClient, tag: Tag | null): Promise<HomeShelf> {
  const { data, error } = await admin.rpc('practice_hub_page', {
    p_tag_id: tag?.id ?? null,
    p_query: null,
    p_listening_only: false,
    p_limit: SHELF_SIZE,
    p_offset: 0,
  })
  if (error) throw new Error(`student-home: goi practice_hub_page loi ${error.code ?? '?'}`)

  const rows = (data ?? []) as HubRow[]
  return {
    tag,
    total: Number(rows[0]?.total_count ?? 0),
    exams: rows.map((r) => ({
      id: r.id,
      title: r.title,
      tags: r.tags,
      parts: r.parts,
      hasListening: r.has_listening,
      questionCount: r.question_count,
    })),
  }
}

export async function loadShelves(admin: SupabaseClient): Promise<HomeShelf[]> {
  const { data, error } = await admin.from('tags').select('id, name').order('name').limit(MAX_TAG_SHELVES)
  if (error) throw new Error(`student-home: doc tags loi ${error.code ?? '?'}`)

  const tags = (data ?? []) as Tag[]
  const shelves = await Promise.all([loadShelf(admin, null), ...tags.map((t) => loadShelf(admin, t))])
  return shelves.filter((s) => s.total > 0)
}
