import { CheckCircle2, Info, Play, Rocket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function VocabReviewBanner({ due }: { due: number | null }) {
  return (
    <section
      aria-labelledby="vocab-review-banner"
      className="from-primary-soft to-card flex flex-col gap-3 rounded-2xl bg-gradient-to-br via-amber-50 p-4 sm:p-5 lg:flex-row lg:items-center dark:via-card"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        <span aria-hidden className="bg-card text-primary grid size-12 shrink-0 place-items-center rounded-full shadow-sm sm:size-14">
          {due === 0 ? <CheckCircle2 className="size-6 sm:size-7" /> : <Rocket className="size-6 sm:size-7" />}
        </span>
        <div className="min-w-0">
          <h2 id="vocab-review-banner" className="text-lg font-extrabold sm:text-xl">
            {due === 0 ? 'Hôm nay đã ôn xong' : 'Ôn tập Flashcard hôm nay'}
          </h2>
          <p className="text-muted-foreground text-sm">
            {due === null
              ? 'Đang kiểm tra thẻ đến hạn…'
              : due === 0
                ? 'Không còn thẻ nào đến hạn. Quay lại sau để giữ nhịp ôn nhé!'
                : (
                    <>
                      <strong className="text-primary-soft-foreground">{due} thẻ</strong> đến hạn theo thuật toán FSRS-6. Ôn ngay để ghi nhớ lâu hơn nhé!
                    </>
                  )}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {due !== null && due > 0 && (
          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link to="/vocab/review">
              <Play aria-hidden />
              Bắt đầu ôn tập ({due})
            </Link>
          </Button>
        )}
        <div className="bg-card/80 border-border flex items-center gap-2 rounded-xl border px-3 py-2">
          <Info className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <div className="text-xs leading-tight">
            <p className="font-bold">FSRS-6</p>
            <p className="text-muted-foreground">Tối ưu lịch ôn theo khả năng ghi nhớ</p>
          </div>
        </div>
      </div>
    </section>
  )
}
