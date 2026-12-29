import type { JSONContent } from '@tiptap/core'

export type NoteContent = JSONContent

export type NoteTarget = { questionId: string; part: number; questionNo: number }

export type Note = NoteTarget & { content: NoteContent }

export type SaveStatus = { kind: 'idle' | 'saving' | 'saved' } | { kind: 'error'; message: string }
