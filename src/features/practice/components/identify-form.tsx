import { useState } from 'react'
import { AlertCircle, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Props = {
  onSubmit: (name: string) => void
  submitting: boolean
  rejected: string | null
  failed: string | null
  onRetry: () => void
}

export function IdentifyForm({ onSubmit, submitting, rejected, failed, onRetry }: Props) {
  const [name, setName] = useState('')

  const submit = () => {
    const trimmed = name.trim()
    if (trimmed.length === 0) return
    onSubmit(trimmed)
  }

  return (
    <Card>
      <CardContent className="space-y-6">
        <div className="space-y-1">
          <p className="text-muted-foreground text-sm tracking-wide uppercase">Luyện tập</p>
          <h1 className="text-xl font-bold">Nhập họ và tên của bạn</h1>
        </div>

        <div className="bg-primary-soft border-primary-soft-border flex items-start gap-2 rounded-lg border p-4 text-sm">
          <Info className="text-primary-soft-foreground mt-0.5 size-4 shrink-0" />
          <p className="text-primary-soft-foreground">
            Gõ <strong>đúng họ và tên như giáo viên đã nhập</strong> — đầy đủ,{' '}
            <strong>có dấu</strong>, không viết tắt.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="identify-form-name">Họ và tên</Label>
            <Input
              id="identify-form-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              maxLength={120}
              placeholder="Họ và tên"
            />
          </div>

          {rejected !== null && (
            <div className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg p-4 text-sm">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>{rejected}</p>
            </div>
          )}

          {failed !== null && (
            <div className="bg-destructive/10 text-destructive space-y-2 rounded-lg p-4 text-sm">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <p>{failed}</p>
              </div>
              <button
                type="button"
                onClick={onRetry}
                disabled={submitting}
                className="font-semibold underline disabled:opacity-50"
              >
                Thử lại
              </button>
            </div>
          )}

          <Button type="submit" disabled={submitting || name.trim().length === 0} className="w-full">
            {submitting ? 'Đang vào…' : 'Vào luyện tập'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
