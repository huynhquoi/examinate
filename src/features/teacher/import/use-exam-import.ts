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

  const pickMedia = useCallback(
    async (files: File[]) => {
      const next = new Map(files.map((f) => [f.name, f]))
      setMedia(next)
      setError(null)

      const { durations: measured, errors } = await measureAll(files, (done, total) =>
        setBusy({ kind: 'measuring', done, total }),
      )
      setDurations(measured)
      setBusy({ kind: 'idle' })
      if (errors.length > 0) setError(errors.slice(0, 3).join(' · '))

      if (xlsx) void doRead(xlsx, [...next.keys()])
    },
    [doRead, xlsx],
  )

  const submit = useCallback(async () => {
    if (!xlsx || !read?.groups || !read.questions) return
    setError(null)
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
        groups: read.groups,
        questions: read.questions,
        mediaPaths,
        durations,
      })

      if (!result.ok) {
        setRead({ ...result, groups: read.groups, questions: read.questions })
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
  }, [durations, media, mediaNames, navigate, qc, read, title, xlsx])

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
    pickXlsx,
    pickMedia,
    submit,
  }
}
