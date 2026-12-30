import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Crumb } from './resolve-breadcrumbs'

type BreadcrumbLabelContextValue = {
  label: string | null
  setLabel: (label: string | null) => void
  parent: Crumb | null
  setParent: (parent: Crumb | null) => void
}

const BreadcrumbLabelContext = createContext<BreadcrumbLabelContextValue | null>(null)

export function BreadcrumbLabelProvider({ children }: { children: ReactNode }) {
  const [label, setLabel] = useState<string | null>(null)
  const [parent, setParent] = useState<Crumb | null>(null)
  const value = useMemo(() => ({ label, setLabel, parent, setParent }), [label, parent])

  return (
    <BreadcrumbLabelContext.Provider value={value}>{children}</BreadcrumbLabelContext.Provider>
  )
}

export function useBreadcrumbLabelValue(): string | null {
  return useContext(BreadcrumbLabelContext)?.label ?? null
}

export function useBreadcrumbParentValue(): Crumb | null {
  return useContext(BreadcrumbLabelContext)?.parent ?? null
}

// For a screen whose parent is only known from its data, such as the class of a student.
export function useBreadcrumbParent(label: string | null | undefined, to: string): void {
  const setParent = useContext(BreadcrumbLabelContext)?.setParent

  useEffect(() => {
    if (!setParent) return
    setParent(label ? { label, to } : null)
    return () => setParent(null)
  }, [setParent, label, to])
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
