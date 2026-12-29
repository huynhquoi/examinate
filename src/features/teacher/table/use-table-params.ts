import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { patchTableParams, readTableParams, type TablePatch, type TableSchema } from './table-params'

// `schema` must be a module constant: a new object each render would recompute the state each render.
export function useTableParams<F extends string>(schema: TableSchema<F>) {
  const [params, setParams] = useSearchParams()
  const state = useMemo(() => readTableParams(params, schema), [params, schema])

  const update = useCallback(
    (patch: TablePatch<F>, options?: { replace?: boolean }) =>
      setParams((current) => patchTableParams(current, patch, schema), options),
    [setParams, schema],
  )
  const search = useCallback((q: string) => update({ q }, { replace: true }), [update])

  return { state, update, search }
}
