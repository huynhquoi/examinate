import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { expireSession } from '@/features/auth/use-session'
import type { StudyLoadError } from '../practice-study-types'

type Props = {
  error: StudyLoadError
  onRetry: () => void
  onBackToHub: () => void
}

export function StudyLoadErrorView({ error, onRetry, onBackToHub }: Props) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <Card className="w-full max-w-md border-destructive/40">
        <CardContent className="space-y-4 text-center">
          <p role="alert" className="text-sm">
            {error.message}
          </p>
          {error.kind === 'closed' && (
            <Button type="button" variant="outline" onClick={onBackToHub}>
              Quay lại danh sách đề
            </Button>
          )}
          {error.kind === 'identity' && (
            <Button type="button" onClick={() => void expireSession()}>
              Đăng nhập lại
            </Button>
          )}
          {error.kind === 'generic' && (
            <Button type="button" variant="outline" onClick={onRetry}>
              Thử lại
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
