import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authErrorMessage, judgeDemo } from '../../lib/auth'
import type { JudgeDemoNavigationState } from '../../lib/demo-entry'
import { RunIdSchema } from '../../lib/ids'

const MISSING_RUN_NOTICE: JudgeDemoNavigationState = {
  judgeDemoMissingBaselineRunId: true,
}

/**
 * One-click judge entry (FR-AUTH-02): create the ephemeral demo session, then
 * open the shared template baseline Overview. No engine involvement.
 */
export function DemoEntry() {
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function startDemo() {
    if (pending) return
    setPending(true)
    setError(null)

    try {
      const session = await judgeDemo()
      const runId = RunIdSchema.safeParse(session.templateBaselineRunId)

      if (runId.success) {
        navigate(`/overview/${runId.data}`)
        return
      }

      // Never invent a run ID: land on the Overview, which resolves the latest
      // template baseline once the gateway returns the contract field.
      navigate('/overview', { state: MISSING_RUN_NOTICE })
    } catch (cause) {
      setError(authErrorMessage(cause))
      setPending(false)
    }
  }

  return (
    <div className="mt-10 flex flex-col items-center">
      <button
        type="button"
        onClick={startDemo}
        disabled={pending}
        aria-busy={pending}
        className="inline-flex items-center justify-center rounded-md bg-[var(--color-orange)] px-6 py-3 text-base font-semibold text-white shadow-[var(--shadow-glow)] transition-colors hover:bg-[var(--color-orange-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? 'Opening live demo…' : 'Open live demo'}
      </button>

      {error ? (
        <p role="alert" className="mt-3 max-w-md text-center text-sm text-[var(--color-flash-white)]">
          {error}
        </p>
      ) : null}
    </div>
  )
}
