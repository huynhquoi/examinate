export function ErrorNote({ error, fallback }: { error: unknown; fallback: string }) {
  if (error === null || error === undefined) return null
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
      {error instanceof Error ? error.message : fallback}
    </p>
  )
}
