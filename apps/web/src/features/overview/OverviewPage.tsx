import { Link, useLocation, useParams } from 'react-router-dom'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { isJudgeDemoMissingBaseline } from '../../lib/demo-entry'
import { RunIdSchema } from '../../lib/ids'
import {
  pickLatestBaselineRun,
  useCompletedRuns,
  useRun,
  useRunResults,
} from '../../lib/run-queries'
import { useAuthStore } from '../../stores/auth'
import type { RunResponse } from '../../types'
import { OverviewResults } from './OverviewResults'

function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'unavailable'
}

function LoadingResults({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <p className="text-sm text-[var(--color-dark-slate-light)]">{label}</p>
      <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)]"
          />
        ))}
      </div>
    </div>
  )
}

function ResultsError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  // Only client-side safe messages are shown (ApiError.message comes from a
  // fixed map, never from the response body).
  const message =
    error instanceof ApiError
      ? error.message
      : 'The results could not be loaded.'
  const requestId = error instanceof ApiError ? error.requestId : undefined

  return (
    <div
      role="alert"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h2 className="text-xl font-semibold">Results could not be loaded</h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">{message}</p>
      {requestId ? (
        <p className="font-mono text-xs text-[var(--color-dark-slate-light)]">
          Request {requestId}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-[var(--color-surface-pure)] hover:bg-[var(--color-orange-hover)]"
      >
        Try again
      </button>
    </div>
  )
}

function RunNotReady({ run }: { run: RunResponse }) {
  if (run.status === 'failed' || run.status === 'cancelled') {
    return (
      <section
        aria-labelledby="run-ended-title"
        className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
      >
        <h2 id="run-ended-title" className="text-xl font-semibold">
          {run.status === 'failed'
            ? 'This run failed'
            : 'This run was cancelled'}
        </h2>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          No results were produced, so there is nothing to show on the Overview.
        </p>
        <Link
          to="/scenarios"
          className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
        >
          Open scenarios
        </Link>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="run-pending-title"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h2 id="run-pending-title" className="text-xl font-semibold">
        This run hasn&apos;t finished yet
      </h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Results appear here as soon as the simulation completes.
      </p>
      <Link
        to={`/runs/${run.id}/monitor`}
        className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
      >
        Open run monitor
      </Link>
    </section>
  )
}

function NoBaselineRun() {
  return (
    <section
      aria-labelledby="no-baseline-title"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h2 id="no-baseline-title" className="text-xl font-semibold">
        No completed baseline run yet
      </h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        The shared template baseline is not available for this account yet.
        Once a run completes it appears here automatically.
      </p>
      <Link
        to="/scenarios"
        className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
      >
        Open scenarios
      </Link>
    </section>
  )
}

function RunOverview({ runId }: { runId: string }) {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runQuery = useRun(userId, runId)
  const run = runQuery.data
  const resultsQuery = useRunResults(userId, runId, run?.status === 'completed')

  if (runQuery.isPending) return <LoadingResults label="Loading run…" />

  if (runQuery.isError) {
    return isUnavailable(runQuery.error) ? (
      <UnavailableState />
    ) : (
      <ResultsError
        error={runQuery.error}
        onRetry={() => void runQuery.refetch()}
      />
    )
  }

  if (!run) return <NoBaselineRun />

  if (run.status !== 'completed') return <RunNotReady run={run} />

  if (resultsQuery.isPending) {
    return <LoadingResults label="Loading risk results…" />
  }

  if (resultsQuery.isError) {
    return isUnavailable(resultsQuery.error) ? (
      <UnavailableState />
    ) : (
      <ResultsError
        error={resultsQuery.error}
        onRetry={() => void resultsQuery.refetch()}
      />
    )
  }

  if (!resultsQuery.data) return <NoBaselineRun />

  return <OverviewResults results={resultsQuery.data} />
}

/**
 * `/overview` without a `:runId` opens the latest template baseline, which is
 * what the judge-demo fallback lands on when the gateway omits a run ID.
 */
function BaselineOverview() {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runsQuery = useCompletedRuns(userId)

  if (runsQuery.isPending) {
    return <LoadingResults label="Finding the latest template baseline…" />
  }

  if (runsQuery.isError) {
    return isUnavailable(runsQuery.error) ? (
      <UnavailableState />
    ) : (
      <ResultsError
        error={runsQuery.error}
        onRetry={() => void runsQuery.refetch()}
      />
    )
  }

  const baseline = pickLatestBaselineRun(runsQuery.data?.items ?? [])
  const runId = baseline ? RunIdSchema.safeParse(baseline.id) : null

  if (!runId?.success) return <NoBaselineRun />

  return <RunOverview runId={runId.data} />
}

function OverviewHeader() {
  const location = useLocation()
  const missingBaselineRun = isJudgeDemoMissingBaseline(location.state)

  return (
    <header>
      <h1 className="text-2xl font-semibold">Executive Overview</h1>
      <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
        Quarterly earnings-at-risk, the simulated distribution behind it, and
        the modules that drive the tail.
      </p>

      {missingBaselineRun ? (
        <p
          role="status"
          className="mt-4 rounded-md border-l-4 border-[var(--color-orange)] bg-[var(--color-orange-subtle)] px-4 py-3 text-sm text-[var(--color-dark-slate)]"
        >
          The judge-demo response did not include a template baseline run ID, so
          this Overview resolved the latest baseline itself. Contract addition
          needed: <code className="font-mono text-xs">templateBaselineRunId</code>{' '}
          on the{' '}
          <code className="font-mono text-xs">POST /auth/judge-demo</code>{' '}
          response.
        </p>
      ) : null}
    </header>
  )
}

export function OverviewPage() {
  const { runId } = useParams()

  return (
    <div className="space-y-6">
      <OverviewHeader />
      {runId === undefined ? (
        <BaselineOverview />
      ) : (
        <RunOverview runId={runId} />
      )}
    </div>
  )
}
