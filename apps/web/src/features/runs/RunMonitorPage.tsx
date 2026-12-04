import { CancelRunRequestSchema, CancelRunResponseSchema } from '@meridian/contracts'
import { useState, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ConvergenceLine } from '../../components/charts/ConvergenceLine'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError, apiPost, seg } from '../../lib/api-client'
import { liveClient } from '../../lib/live-client'
import { useRun, useRunResults } from '../../lib/run-queries'
import { queryKeys } from '../../lib/query-keys'
import { useAuthStore } from '../../stores/auth'
import { useLiveRunsStore } from '../../stores/live-runs'
import type { RunErrorCode, RunResponse } from '../../types'

const EMPTY_TRACE: ReadonlyArray<{
  iterationsDone: number
  meanLoss: number
  var95: number
}> = []

const RUN_ERROR_MESSAGES: Record<RunErrorCode, string> = {
  INVALID_CONFIG: 'The scenario configuration was rejected. Edit the scenario and try again.',
  CONTRACT_MISMATCH: 'The simulation engine could not read this run configuration.',
  NUMERIC_FAILURE: 'The simulation encountered an invalid numerical result.',
  RUN_TIMEOUT: 'The simulation took too long to finish.',
  PERSIST_FAILED: 'The simulation finished, but its results could not be saved.',
  DELIVERY_LIMIT_EXCEEDED: 'The simulation could not be completed after several attempts.',
  HEARTBEAT_TIMEOUT: 'The simulation worker stopped responding.',
  QUEUE_TIMEOUT: 'The simulation waited too long in the queue.',
  PUBLISH_FAILED: 'The simulation could not be added to the queue.',
  SNAPSHOT_NOT_READY: 'The data snapshot is not calibrated yet.',
  INTERNAL: 'The simulation failed unexpectedly.',
}

function RunLoading() {
  return (
    <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
      Loading run…
    </p>
  )
}

export function RunMonitorPage() {
  const { id: runId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runQuery = useRun(userId, runId)
  const run = runQuery.data
  const queriedRunId = run?.id
  const queriedRunStatus = run?.status
  const resultsQuery = useRunResults(
    userId,
    runId,
    run?.status === 'completed',
  )
  const progress = useLiveRunsStore(
    (state) => state.runs[runId]?.progress,
  )
  const trace = useLiveRunsStore(
    (state) => state.runs[runId]?.trace ?? EMPTY_TRACE,
  )
  const liveFailureCode = useLiveRunsStore(
    (state) => state.failures[runId],
  )
  const [cancelPending, setCancelPending] = useState(false)
  const [cancelMessage, setCancelMessage] = useState<string | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const navigationStarted = useRef(false)
  const registeredRunId = useRef<string | null>(null)

  useEffect(() => {
    if (!queriedRunId || !queriedRunStatus) return
    liveClient.registerRun(queriedRunId, queriedRunStatus)
    registeredRunId.current = queriedRunId
  }, [queriedRunId, queriedRunStatus])

  useEffect(() => {
    return () => {
      if (registeredRunId.current) {
        liveClient.unregisterRun(registeredRunId.current)
        registeredRunId.current = null
      }
    }
  }, [runId])

  useEffect(() => {
    if (
      run?.status === 'completed' &&
      resultsQuery.data &&
      !navigationStarted.current
    ) {
      navigationStarted.current = true
      navigate(`/overview/${runId}`, { replace: true })
    }
  }, [navigate, resultsQuery.data, run?.status, runId])

  async function cancelRun() {
    if (!run || cancelPending) return
    setCancelPending(true)
    setCancelMessage(null)
    setCancelError(null)
    try {
      const response = await apiPost(
        `/runs/${seg(runId)}/cancel`,
        CancelRunRequestSchema,
        {},
        CancelRunResponseSchema,
      )
      setCancelMessage('Cancellation requested.')
      if (userId) {
        queryClient.setQueryData<RunResponse>(
          queryKeys.run(userId, runId),
          (current) =>
            current ? { ...current, status: response.status } : current,
        )
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setCancelMessage('This run has already finished.')
        void runQuery.refetch()
      } else {
        setCancelError(
          error instanceof ApiError
            ? error.message
            : 'The cancellation request failed. Please try again.',
        )
      }
    } finally {
      setCancelPending(false)
    }
  }

  if (runQuery.isPending) return <RunLoading />

  if (runQuery.isError) {
    if (runQuery.error instanceof ApiError && runQuery.error.kind === 'unavailable') {
      return <UnavailableState />
    }
    return (
      <section role="alert" className="space-y-3">
        <h1 className="text-2xl font-semibold">Run could not be loaded</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          {runQuery.error instanceof ApiError
            ? runQuery.error.message
            : 'The run could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={() => void runQuery.refetch()}
          className="rounded-md border border-[var(--color-border-subtle)] px-3 py-2 text-sm font-semibold"
        >
          Try again
        </button>
      </section>
    )
  }

  if (!run) return <UnavailableState />

  if (run.status === 'completed') {
    if (resultsQuery.isError) {
      return (
        <section className="space-y-3">
          <h1 className="text-2xl font-semibold">Run Monitor</h1>
          <div role="alert" className="space-y-3">
            <h2 className="text-lg font-semibold">Results could not be loaded</h2>
            <p className="text-sm text-[var(--color-dark-slate-light)]">
              {resultsQuery.error instanceof ApiError
                ? resultsQuery.error.message
                : 'The results could not be loaded.'}
            </p>
            <button
              type="button"
              onClick={() => void resultsQuery.refetch()}
              className="rounded-md border border-[var(--color-border-subtle)] px-3 py-2 text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        </section>
      )
    }
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Run Monitor</h1>
        <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
          Loading results…
        </p>
      </section>
    )
  }

  if (run.status === 'failed') {
    const errorCode = run.errorCode ?? liveFailureCode
    return (
      <section className="space-y-4">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold">Simulation failed</h1>
          <p className="text-sm text-[var(--color-dark-slate-light)]">
            This run failed. Your scenario is unchanged and remains editable.
          </p>
        </header>
        <div
          role="alert"
          className="space-y-2 rounded-lg border-l-4 border-[var(--color-status-danger)] bg-[var(--color-surface-pure)] p-4"
        >
          <p className="font-semibold">
            Error code: {errorCode ?? 'Not provided'}
          </p>
          <p className="text-sm text-[var(--color-dark-slate-light)]">
            {errorCode
              ? RUN_ERROR_MESSAGES[errorCode]
              : 'The service did not provide a failure code. Please try again later.'}
          </p>
        </div>
        <Link
          to={`/scenarios/${run.scenarioVersionId}`}
          className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
        >
          Edit scenario
        </Link>
      </section>
    )
  }

  if (run.status === 'cancelled') {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Run cancelled</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          The simulation stopped and did not produce results.
        </p>
        <Link
          to={`/scenarios/${run.scenarioVersionId}`}
          className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
        >
          Edit scenario
        </Link>
      </section>
    )
  }

  const percent = progress?.pct ?? 0
  const isActive = run.status === 'queued' || run.status === 'running'

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Run Monitor</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Status: <span className="font-semibold">{run.status}</span>
        </p>
      </header>

      <section
        aria-label="Run progress"
        className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
      >
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span>
            {progress
              ? `${progress.iterationsDone.toLocaleString()} of ${run.iterations.toLocaleString()} iterations`
              : `${run.iterations.toLocaleString()} iterations`}
          </span>
          <span>{Math.floor(percent)}%</span>
        </div>
        <progress
          aria-label="Simulation progress"
          max={100}
          value={percent}
          className="w-full accent-[var(--color-orange)]"
        />
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          {progress ? progress.itersPerSec.toLocaleString() : '0'} iterations/sec
        </p>
      </section>

      {trace.length > 0 ? (
        <ConvergenceLine
          title="Running VaR95 convergence"
          points={trace.map((point) => ({
            batch: point.iterationsDone,
            var99: point.var95,
          }))}
          xAxisTitle="Iterations (count)"
          yAxisTitle="VaR95 (USD)"
          signConvention="Loss is positive; earnings impact is negative."
        />
      ) : (
        <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
          Convergence data will appear as the simulation progresses.
        </p>
      )}

      {isActive ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void cancelRun()}
            disabled={cancelPending}
            className="rounded-md border border-[var(--color-border-subtle)] px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelPending ? 'Cancelling…' : 'Cancel run'}
          </button>
          {cancelMessage ? (
            <p role="status" className="text-sm">{cancelMessage}</p>
          ) : null}
          {cancelError ? (
            <p role="alert" className="text-sm text-[var(--color-status-danger)]">
              {cancelError}
            </p>
          ) : null}
        </div>
      ) : (
        <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
          {cancelMessage ?? 'Cancellation requested. Waiting for the run to stop…'}
        </p>
      )}
    </section>
  )
}
