import { forwardRef, useState, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import { captureReturnFocus } from './return-focus'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  container?: HTMLElement | null
  contentProps?: Record<string, string>
  children: ReactNode
}

// Mounts only while the dialog is open, before it takes the focus: the opener still has it.
const FrameContent = forwardRef<HTMLDivElement, Pick<Props, 'title' | 'contentProps' | 'children'>>(function FrameContent(
  { title, contentProps, children },
  ref,
) {
  const [returnFocus] = useState(captureReturnFocus)
  return (
    <Dialog.Content
      ref={ref}
      {...contentProps}
      aria-describedby={undefined}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        returnFocus()
      }}
      className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-border bg-background p-5 shadow-lg outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
    >
      <Dialog.Title className="mb-4 text-lg font-semibold">{title}</Dialog.Title>
      {children}
    </Dialog.Content>
  )
})

export function DialogFrame({ open, onOpenChange, title, container, contentProps, children }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container ?? undefined}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <FrameContent title={title} contentProps={contentProps}>
          {children}
        </FrameContent>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
