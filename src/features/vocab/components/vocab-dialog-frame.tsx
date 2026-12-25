import type { ReactNode } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { vocabUiProps } from '../capture/vocab-zone'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  // A sheet host keeps the dialog inside the Radix modal it was opened from.
  container?: HTMLElement | null
  children: ReactNode
}

export function VocabDialogFrame(props: Props) {
  return <DialogFrame {...props} contentProps={vocabUiProps} />
}
