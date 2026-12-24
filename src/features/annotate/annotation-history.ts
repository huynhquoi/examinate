import type { Shape } from './annotation-types'

export type History = { past: Shape[][]; present: Shape[]; future: Shape[][] }

const MAX_UNDO = 100

export const emptyHistory: History = { past: [], present: [], future: [] }

function commit(h: History, next: Shape[]): History {
  return {
    past: [...h.past, h.present].slice(-MAX_UNDO),
    present: next,
    future: [],
  }
}

export const addShape = (h: History, s: Shape): History => commit(h, [...h.present, s])

export function removeShapes(h: History, ids: ReadonlySet<string>): History {
  if (!h.present.some((s) => ids.has(s.id))) return h
  return commit(
    h,
    h.present.filter((s) => !ids.has(s.id)),
  )
}

export function replaceShape(h: History, s: Shape): History {
  return commit(
    h,
    h.present.map((x) => (x.id === s.id ? s : x)),
  )
}

export const clearAll = (h: History): History => (h.present.length === 0 ? h : commit(h, []))

export const canUndo = (h: History): boolean => h.past.length > 0
export const canRedo = (h: History): boolean => h.future.length > 0

export function undo(h: History): History {
  if (!canUndo(h)) return h
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1],
    future: [h.present, ...h.future],
  }
}

export function redo(h: History): History {
  if (!canRedo(h)) return h
  return {
    past: [...h.past, h.present],
    present: h.future[0],
    future: h.future.slice(1),
  }
}
