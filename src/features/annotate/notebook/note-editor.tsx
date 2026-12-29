import { Highlight } from '@tiptap/extension-highlight'
import { Placeholder } from '@tiptap/extension-placeholder'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { Bold, Highlighter, Italic, List, ListOrdered, Underline, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { toolbarButton, toolbarButtonActive } from '../toolbar-styles'
import type { NoteContent } from './notebook-types'

const EXTENSIONS = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    link: false,
    strike: false,
    trailingNode: false,
  }),
  Highlight,
  Placeholder.configure({ placeholder: 'Viết ghi chú cho câu này…' }),
]

const FORMATS: Array<{ name: string; label: string; Icon: LucideIcon; run: (e: Editor) => void }> = [
  { name: 'bold', label: 'Đậm (Ctrl/Cmd+B)', Icon: Bold, run: (e) => e.chain().focus().toggleBold().run() },
  { name: 'italic', label: 'Nghiêng (Ctrl/Cmd+I)', Icon: Italic, run: (e) => e.chain().focus().toggleItalic().run() },
  { name: 'underline', label: 'Gạch chân (Ctrl/Cmd+U)', Icon: Underline, run: (e) => e.chain().focus().toggleUnderline().run() },
  { name: 'highlight', label: 'Tô màu', Icon: Highlighter, run: (e) => e.chain().focus().toggleHighlight().run() },
  { name: 'bulletList', label: 'Danh sách chấm', Icon: List, run: (e) => e.chain().focus().toggleBulletList().run() },
  { name: 'orderedList', label: 'Danh sách số', Icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run() },
]

const editorClass = cn(
  'min-h-40 px-3 py-2 text-sm leading-relaxed break-words outline-none',
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5',
  '[&_mark]:rounded-xs [&_mark]:bg-yellow-200 [&_mark]:text-black',
  '[&_p.is-editor-empty]:before:text-muted-foreground [&_p.is-editor-empty]:before:pointer-events-none [&_p.is-editor-empty]:before:float-left [&_p.is-editor-empty]:before:h-0 [&_p.is-editor-empty]:before:content-[attr(data-placeholder)]',
)

type Props = {
  label: string
  // Read once on mount; render with a `key` per question.
  initialContent: NoteContent | null
  onChange: (content: NoteContent) => void
}

export function NoteEditor({ label, initialContent, onChange }: Props) {
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: initialContent,
    editorProps: { attributes: { class: editorClass, role: 'textbox', 'aria-multiline': 'true', 'aria-label': label } },
    onUpdate: ({ editor: e }) => onChange(e.getJSON()),
  })
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => FORMATS.filter((f) => e.isActive(f.name)).map((f) => f.name),
  })

  return (
    <div className="border-border bg-background focus-within:ring-ring/60 flex min-h-0 flex-1 flex-col rounded-lg border focus-within:ring-2">
      <div role="toolbar" aria-label="Định dạng ghi chú" className="border-border flex gap-1 overflow-x-auto border-b p-1">
        {FORMATS.map(({ name, label: title, Icon, run }) => (
          <button
            key={name}
            type="button"
            title={title}
            aria-label={title}
            aria-pressed={active.includes(name)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(editor)}
            className={cn(toolbarButton, active.includes(name) && toolbarButtonActive)}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>
      <EditorContent editor={editor} className="min-h-0 flex-1 overflow-y-auto" onClick={() => editor.isFocused || editor.commands.focus('end')} />
    </div>
  )
}
