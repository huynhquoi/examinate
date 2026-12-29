import { useCallback, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { hideImportedExam, importExam, readWorkbook, requestUploadUrls, uploadMedia } from './import-api'
import type { ImportReadResult } from './import-types'
import { measureAll } from './measure-audio'
import { assertMediaSize } from './signed-upload'

export type Busy =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'measuring'; done: number; total: number }
  | { kind: 'uploading'; done: number; total: number; label: string }
  | { kind: 'importing' }

// Set only when the exam was asked to be hidden but the server did not do it on import.
export type ImportedNotice = { hidden: boolean }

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
  const [imported, setImported] = useState<ImportedNotice | null>(null)

  // The guard's ref flips synchronously, so a fast double-click cannot import the exam twice.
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
      if (file && title.trim() === '') setTitle(file.name.replace(/\.xlsx$/i, ''))
      if (file) void doRead(file, mediaNames)
    },
    [doRead, mediaNames, title],
  )

  const applyMedia = useCallback(
    async (files: File[], merge: boolean) => {
      setError(null)
      const next = merge ? new Map(media) : new Map<string, File>()
      for (const f of files) next.set(f.name, f)
      setMedia(next)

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

  const pickMedia = useCallback((files: File[]) => applyMedia(files, true), [applyMedia])
  const addMedia = pickMedia

  const clearMedia = useCallback(() => {
    setMedia(new Map())
    setDurations({})
    if (xlsx) void doRead(xlsx, [])
  }, [doRead, xlsx])

  const submit = useCallback(async (hidden: boolean) => {
    if (imported !== null || !xlsx || !read?.groups || !read.questions) return
    const groups = read.groups
    const questions = read.questions
    await guard.run(async () => {
      setError(null)
      setBusy({ kind: 'uploading', done: 0, total: mediaNames.length, label: '' })
      try {
        // Check every file before the first PUT, or files uploaded ahead of the oversized one are left orphaned.
        for (const file of media.values()) assertMediaSize(file)
        const plan =
          mediaNames.length > 0
            ? await requestUploadUrls(mediaNames)
            : { examId: crypto.randomUUID(), uploads: [] }

        setBusy({ kind: 'uploading', done: 0, total: plan.uploads.length, label: '' })
        const { mediaPaths, errors } = await uploadMedia(plan, media, (done, total, label) =>
          setBusy({ kind: 'uploading', done, total, label }),
        )
        if (errors.length > 0) {
          setError(errors.slice(0, 3).join(' · '))
          setBusy({ kind: 'idle' })
          return
        }

        setBusy({ kind: 'importing' })
        const result = await importExam({
          examId: plan.examId,
          title: title.trim(),
          groups,
          questions,
          mediaPaths,
          durations,
          isDisabled: hidden,
        })

        if (!result.ok) {
          setRead({ ...result, groups, questions })
          setError('Server từ chối lúc ghi — xem danh sách lỗi bên dưới.')
          setBusy({ kind: 'idle' })
          return
        }
        if (hidden && result.isDisabled !== true) {
          setImported({ hidden: await hideImportedExam(plan.examId).catch(() => false) })
          setBusy({ kind: 'idle' })
          await qc.invalidateQueries({ queryKey: ['teacher', 'exams'] })
          return
        }
        // Invalidate before navigating, or the 30s staleTime hides the newly imported exam.
        await qc.invalidateQueries({ queryKey: ['teacher', 'exams'] })
        navigate('/admin/exams')
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setBusy({ kind: 'idle' })
      }
    })
  }, [durations, guard, imported, media, mediaNames, navigate, qc, read, title, xlsx])

  return {
    title,
    setTitle,
    mediaNames,
    durations,
    read,
    busy,
    error,
    working,
    canImport: read?.ok === true && title.trim() !== '' && !working && imported === null,
    imported,
    groups: read?.groups,
    pickXlsx,
    pickMedia,
    addMedia,
    clearMedia,
    submit,
  }
}
