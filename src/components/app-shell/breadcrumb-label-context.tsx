import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type BreadcrumbLabelContextValue = {
  label: string | null
  setLabel: (label: string | null) => void
}

const BreadcrumbLabelContext = createContext<BreadcrumbLabelContextValue | null>(null)

export function BreadcrumbLabelProvider({ children }: { children: ReactNode }) {
  const [label, setLabel] = useState<string | null>(null)
  const value = useMemo(() => ({ label, setLabel }), [label])

  return (
    <BreadcrumbLabelContext.Provider value={value}>{children}</BreadcrumbLabelContext.Provider>
  )
}

export function useBreadcrumbLabelValue(): string | null {
  return useContext(BreadcrumbLabelContext)?.label ?? null
}

export function useBreadcrumbLabel(label: string | null | undefined): void {
  const setLabel = useContext(BreadcrumbLabelContext)?.setLabel

  useEffect(() => {
    if (!setLabel) return
    setLabel(label ?? null)
// Clear on unmount so the previous page label never lingers on the next page.
    return () => setLabel(null)
  }, [setLabel, label])
}
