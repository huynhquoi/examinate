/**
 * `/j/:slug` — cửa vào từ link lớp. Nhập họ tên để đổi lấy token attempt.
 *
 * ─── ROUTE KHÔNG AUTH THỨ HAI CỦA CẢ APP ───────────────────────────────────
 *
 * Route đầu là `/t/:token`. NEVER #8 nói KHÔNG có route public — route này KHÔNG
 * phải ngoại lệ: nó gác bằng `slug` UUID không đoán được, đúng cùng loại phòng thủ
 * với `/t/:token`. Không có gì hiển thị được nếu không có slug đúng, và slug không
 * liệt kê được từ đâu cả.
 *
 * ─── KIỂM localStorage TRƯỚC KHI HỎI TÊN ───────────────────────────────────
 *
 * Xem `join-token-store.ts` — nó giữ lý do và mọi phép phòng thân của việc nhớ token.
 *
 * ─── KHÔNG GỢI Ý, KHÔNG LIỆT KÊ, KHÔNG AUTOCOMPLETE TÊN ────────────────────
 *
 * Nhập lại đúng tên = vào lại bài cũ, nên tên LÀ credential. `autoComplete="off"`,
 * không `datalist`, không endpoint tra tên. Đây là ràng buộc bảo mật, không phải một
 * lựa chọn UX — và nó là điều kiện để rủi ro "chiếm bài bằng tên bạn cùng lớp" không
 * lan rộng.
 *
 * KHÔNG có TanStack Query ở đây (CLAUDE.md §7): `QueryClientProvider` chỉ tồn tại
 * trong subtree `/teacher`.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, Info, Link2Off } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
// Từ `exam-errors` chứ không qua `exam-api`: route này không cần một hàm nào của
// exam-api, và kéo nó vào chỉ để lấy một class là kéo cả module theo.
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { JoinRejectedError, joinExam } from '@/features/exam/join-api'
import { readJoinToken, saveJoinToken } from '@/features/exam/join-token-store'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function JoinExam() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const guard = useSubmitGuard()
  /** Lỗi server đã cân nhắc — hiện nguyên văn, giữ form để gõ lại. */
  const [rejected, setRejected] = useState<string | null>(null)
  /** Sự cố hệ thống — câu đúng là "thử lại", không phải "gõ lại tên". */
  const [failed, setFailed] = useState<string | null>(null)

  const slugOk = slug !== undefined && UUID_RE.test(slug)

  /**
   * Đã có token trong máy → vào thẳng bài, KHÔNG hỏi tên.
   *
   * `replace: true` để nút Back không đưa em ấy về form nhập tên giữa lúc đang thi.
   * Ref chống lặp vì StrictMode chạy effect hai lần ở dev; CỐ Ý không có cờ `alive`
   * huỷ ở cleanup (HANDOFF §4 — ghép hai thứ đó làm màn hình treo vĩnh viễn).
   */
  const redirectedRef = useRef(false)
  useEffect(() => {
    if (!slugOk || redirectedRef.current) return
    const saved = readJoinToken(slug)
    if (saved === null) return
    redirectedRef.current = true
    navigate(`/t/${saved}`, { replace: true })
  }, [navigate, slug, slugOk])

  const submit = useCallback(() => {
    if (!slugOk) return
    const typed = name.trim()
    if (typed.length === 0) return

    setRejected(null)
    setFailed(null)

    void guard.run(async () => {
      try {
        const { token } = await joinExam(slug, typed)
        saveJoinToken(slug, token)
        navigate(`/t/${token}`, { replace: true })
      } catch (err) {
        if (err instanceof JoinRejectedError) return setRejected(err.message)
        if (err instanceof MalformedPayloadError) {
          return setFailed(`${err.message} Báo giáo viên — tải lại trang sẽ không giúp được.`)
        }
        setFailed('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    })
  }, [guard.run, name, navigate, slug, slugOk])

  // Slug rác → KHÔNG gọi function nào. Không có gì để dò, và không tốn một request.
  if (!slugOk) {
    return (
      <Centered>
        <Card>
          <CardContent className="flex flex-col items-center gap-2 text-center">
            <Link2Off className="text-muted-foreground size-6" />
            <p className="text-lg font-semibold">Link không hợp lệ</p>
            <p className="text-muted-foreground text-sm">
              Mở lại đúng link giáo viên đã gửi. Nếu vẫn không được, báo giáo viên.
            </p>
          </CardContent>
        </Card>
      </Centered>
    )
  }

  return (
    <Centered>
      <Card>
        <CardContent className="space-y-6">
          <div className="space-y-1">
            <p className="text-muted-foreground text-sm tracking-wide uppercase">Vào bài thi</p>
            <h1 className="text-xl font-semibold">Nhập họ và tên của bạn</h1>
          </div>

          {/*
            Nói luật TRƯỚC, không đợi lỗi: khớp tên là chính xác từng dấu (quyết định #5),
            nên em ấy phải biết điều đó trước khi gõ.

            CỐ Ý KHÔNG có tên ví dụ. Một cái tên Việt trông như thật ở đây là gợi ý tên —
            đúng thứ quyết định #2 cấm, vì nhập lại đúng tên là vào lại được bài. Bản đầu
            viết "Ví dụ: Nguyễn Văn An" và roster thật có em "Nguyễn Văn A"; phép thử
            browser bắt được đúng chỗ đó.
          */}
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
              <Label htmlFor="join-exam-name">Họ và tên</Label>
              <Input
                id="join-exam-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={guard.pending}
                // Ba thứ này cùng phục vụ một mục đích: không để trình duyệt hay thiết bị
                // gợi ý tên nào. Tên là credential.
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
                  type="submit"
                  disabled={guard.pending}
                  className="font-semibold underline disabled:opacity-50"
                >
                  Thử lại
                </button>
              </div>
            )}

            <Button
              type="submit"
              disabled={guard.pending || name.trim().length === 0}
              className="w-full"
            >
              {guard.pending ? 'Đang vào bài…' : 'Vào bài thi'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </Centered>
  )
}
