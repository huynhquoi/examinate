import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError, practiceHub } from './practice-api'
import type { PracticeExamCard, PracticeTag } from './practice-types'
import { expireSession } from '@/features/auth/use-session'

export type HubPageParams = {
  tagId: string | null
  q: string
  page: number
  listeningOnly?: boolean
}

export type HubPageState =
  | { status: 'loading' }
  | {
      status: 'ready'
      studentName: string
      tags: PracticeTag[]
      exams: PracticeExamCard[]
      page: number
      pageSize: number
      total: number
      visibleExamIds?: string[]
    }
  | { status: 'error'; message: string }

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

export function usePracticeHubPage(params: HubPageParams) {
  const [state, setState] = useState<HubPageState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })

    practiceHub(
      { page: params.page, tagId: params.tagId, q: params.q, listeningOnly: params.listeningOnly },
      controller.signal,
    )
      .then((hub) => setState({ status: 'ready', ...hub }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        if (err instanceof IdentityExpiredError) {
          void expireSession()
          return
        }
        setState({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách đề.',
        })
      })

    return () => controller.abort()
  }, [params.tagId, params.q, params.page, params.listeningOnly])

  return state
}
