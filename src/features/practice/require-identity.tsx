import type { ReactNode } from 'react'
import { IdentifyForm } from './components/identify-form'
import { useIdentityGate } from './use-identity-gate'

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function RequireIdentity({ children }: { children: ReactNode }) {
  const gate = useIdentityGate()

  if (gate.token === null) {
    return (
      <Centered>
        <IdentifyForm
          onSubmit={gate.submitName}
          submitting={gate.submitting}
          rejected={gate.rejected}
          failed={gate.failed}
          onRetry={gate.retry}
        />
      </Centered>
    )
  }

  return <>{children}</>
}
