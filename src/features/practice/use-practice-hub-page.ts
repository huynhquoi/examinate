import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError, practiceHub } from './practice-api'
import type { PracticeExamCard, PracticeTag } from './practice-types'
import { useIdentityExpiry } from './use-identity-expiry'

export type HubPageParams = {
  tagId: string | null
  q: string
  page: number
  listeningOnly?: boolean
}

export type HubPageState =
  | { status: 'loading' }
  | { status: 'need-identify' }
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
  const identity = useIdentityExpiry()
  const [state, setState] = useState<HubPageState>({ status: 'loading' })

  useEffect(() => {
    if (identity.token === null) {
      setState({ status: 'need-identify' })
      return
    }

    const controller = new AbortController()
    setState({ status: 'loading' })

    practiceHub(
      identity.token,
      { page: params.page, tagId: params.tagId, q: params.q, listeningOnly: params.listeningOnly },
      controller.signal,
    )
      .then((hub) => setState({ status: 'ready', ...hub }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        if (err instanceof IdentityExpiredError) {
          identity.reportExpired()
          return
        }
        setState({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách đề.',
        })
      })

    return () => controller.abort()
  }, [identity.token, params.tagId, params.q, params.page, params.listeningOnly])

  return { state, identity }
}
