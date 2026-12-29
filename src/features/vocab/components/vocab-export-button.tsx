import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { Button } from '@/components/ui/button'
import { vocabExport } from '../vocab-api'
import type { VocabListParams } from '../vocab-types'

type Props = { filter: Omit<VocabListParams, 'page'>; disabled: boolean; hint: string | null }

// Local calendar date: the file name matches the day the student sees on their device.
const todayStamp = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function VocabExportButton({ filter, disabled, hint }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const blob = await vocabExport(filter)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `so-tu-vung-${todayStamp()}.xlsx`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof PracticeRejectedError ? err.message : 'Không xuất được file. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="outline" onClick={run} disabled={disabled || busy} aria-busy={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Download />}
        {busy ? 'Đang xuất…' : 'Xuất Excel'}
      </Button>
      {hint && <p className="text-muted-foreground max-w-56 text-right text-xs">{hint}</p>}
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
