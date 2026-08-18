/**
 * Điều phối ba bước nhập đề: đọc Excel → đo + upload media → ghi DB.
 *
 * ─── VÌ SAO ĐỌC LẠI MỖI KHI MEDIA ĐỔI ──────────────────────────────────────
 *
 * Danh sách "thiếu file" phụ thuộc CẢ HAI đầu vào (rows tham chiếu file nào, GV đã chọn
 * file nào). Chỉ đọc lại khi đổi Excel thì panel sẽ nói thiếu những file GV vừa chọn
 * xong — một panel nói dối. Đọc lại chỉ tốn một request, file Excel có 100 KB.
 */
import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { importExam, readWorkbook, requestUploadUrls, uploadMedia } from './import-api'
import type { ImportReadResult } from './import-types'
import { measureAll } from './measure-audio'

export type Busy =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'measuring'; done: number; total: number }
  | { kind: 'uploading'; done: number; total: number; label: string }
  | { kind: 'importing' }

export function useExamImport() {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [title, setTitle] = useState('')
  const [xlsx, setXlsx] = useState<File | null>(null)
  const [media, setMedia] = useState<Map<string, File>>(new Map())
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [read, setRead] = useState<ImportReadResult | null>(null)
  const [busy, setBusy] = useState<Busy>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)

  /**
   * Chốt double-click bằng `useSubmitGuard` — ref bên trong đổi tức thì, không đợi
   * re-render, nên hai lần click liên tiếp trước khi React kịp render vẫn chỉ lọt một
   * lần gọi. Đã quan sát: click nhanh 2 lần từng tạo 2 đề giống nhau (commit c503fb8).
   */
  const guard = useSubmitGuard()

  const mediaNames = useMemo(() => [...media.keys()], [media])
  const working = busy.kind !== 'idle'

  const doRead = useCallback(async (file: File, names: string[]) => {
    setBusy({ kind: 'reading' })
    setError(null)
    try {
      setRead(await readWorkbook(file, names))
    } catch (err) {
      setRead(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy({ kind: 'idle' })
    }
  }, [])

  const pickXlsx = useCallback(
    (file: File | null) => {
      setXlsx(file)
      setRead(null)
      // Tên đề mặc định = tên file, GV sửa được. Không tự đoán từ nội dung: tiêu đề nằm
      // trong sách, không nằm trong file.
      if (file && title.trim() === '') setTitle(file.name.replace(/\.xlsx$/i, ''))
      if (file) void doRead(file, mediaNames)
    },
    [doRead, mediaNames, title],
  )

  /**
   * Đặt danh sách media rồi đo lại độ dài audio.
   *
   * `merge = true` để GỘP thay vì thay thế: 54 file audio đến từ panel cắt băng, còn
   * ảnh Part 1/7 GV chọn riêng. Thay thế thì bên nào tới sau xoá sạch bên kia.
   */
  const applyMedia = useCallback(
    async (files: File[], merge: boolean) => {
      setError(null)
      const next = merge ? new Map(media) : new Map<string, File>()
      for (const f of files) next.set(f.name, f)
      setMedia(next)

      // Chỉ đo lại những file CHƯA có số đo — cắt 54 đoạn rồi đo lại từ đầu là chờ vô ích.
      const toMeasure = [...next.values()].filter((f) => durations[f.name] === undefined)
      const { durations: measured, errors } = await measureAll(toMeasure, (done, total) =>
        setBusy({ kind: 'measuring', done, total }),
      )
      setDurations((prev) => ({ ...prev, ...measured }))
      setBusy({ kind: 'idle' })
      if (errors.length > 0) setError(errors.slice(0, 3).join(' · '))

      if (xlsx) void doRead(xlsx, [...next.keys()])
    },
    [doRead, durations, media, xlsx],
  )

  /**
   * CẢ HAI đường chọn media đều GỘP, không thay thế.
   *
   * Trước đây picker thư mục thay thế cả danh sách — hợp lý khi nó là đường duy nhất.
   * Từ khi có panel cắt băng thì không: GV nhận 54 file audio rồi chọn thêm thư mục ảnh
   * là mất sạch 54 file đó, và triệu chứng chỉ là "Thiếu 54 file" không rõ vì sao. Đã
   * quan sát trực tiếp trên browser.
   *
   * Muốn xoá thì có nút riêng — không hành động nào âm thầm phá việc đã làm.
   */
  const pickMedia = useCallback((files: File[]) => applyMedia(files, true), [applyMedia])
  const addMedia = pickMedia

  const clearMedia = useCallback(() => {
    setMedia(new Map())
    setDurations({})
    if (xlsx) void doRead(xlsx, [])
  }, [doRead, xlsx])

  const submit = useCallback(async () => {
    if (!xlsx || !read?.groups || !read.questions) return
    // Chụp lại tham chiếu narrowed — bên trong callback của `guard.run`, TS không giữ
    // được narrowing của `read.groups`/`read.questions` vì `read` là state có thể đổi.
    const groups = read.groups
    const questions = read.questions
    await guard.run(async () => {
      setError(null)
      // Hiện loading NGAY lúc click, trước cả request đầu tiên — không chờ network trả về
      // rồi mới đổi label. `total` dùng tạm `mediaNames.length`, cập nhật lại đúng số khi có `plan`.
      setBusy({ kind: 'uploading', done: 0, total: mediaNames.length, label: '' })
      try {
        // 1. Xin URL upload — `examId` do server sinh, và mọi path sẽ nằm dưới nó.
        const plan =
          mediaNames.length > 0
            ? await requestUploadUrls(mediaNames)
            : { examId: crypto.randomUUID(), uploads: [] }

        // 2. Upload media trực tiếp lên Storage.
        setBusy({ kind: 'uploading', done: 0, total: plan.uploads.length, label: '' })
        const { mediaPaths, errors } = await uploadMedia(plan, media, (done, total, label) =>
          setBusy({ kind: 'uploading', done, total, label }),
        )
        if (errors.length > 0) {
          setError(errors.slice(0, 3).join(' · '))
          setBusy({ kind: 'idle' })
          return
        }

        // 3. Ghi DB. Server validate LẠI trước khi ghi.
        setBusy({ kind: 'importing' })
        const result = await importExam({
          examId: plan.examId,
          title: title.trim(),
          groups,
          questions,
          mediaPaths,
          durations,
        })

        if (!result.ok) {
          setRead({ ...result, groups, questions })
          setError('Server từ chối lúc ghi — xem danh sách lỗi bên dưới.')
          setBusy({ kind: 'idle' })
          return
        }
        /**
         * Phải invalidate TRƯỚC khi điều hướng.
         *
         * `useExams` có `staleTime: 30_000` và danh sách đề đã được fetch lúc GV đi qua
         * trang Đề thi. Không invalidate thì GV nhập đề xong, quay về, và KHÔNG THẤY đề
         * mình vừa nhập trong 30 giây — rồi bấm nhập lại. Đã quan sát trực tiếp trên browser.
         */
        await qc.invalidateQueries({ queryKey: ['teacher', 'exams'] })
        navigate('/teacher/exams')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setBusy({ kind: 'idle' })
      }
    })
  }, [durations, guard, media, mediaNames, navigate, qc, read, title, xlsx])

  return {
    title,
    setTitle,
    mediaNames,
    durations,
    read,
    busy,
    error,
    working,
    canImport: read?.ok === true && title.trim() !== '' && !working,
    groups: read?.groups,
    pickXlsx,
    pickMedia,
    addMedia,
    clearMedia,
    submit,
  }
}
