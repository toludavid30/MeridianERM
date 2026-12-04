import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { HistogramChart } from '../../components/charts/HistogramChart'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { formatPercent } from '../../lib/format'
import { interpolateLeadTimeQuantile } from '../../lib/quantile-interp'
import { useRun, useRunResults } from '../../lib/run-queries'
import { useScenario } from '../../lib/scenario-queries'
import { useAuthStore } from '../../stores/auth'
import type { PerOrderResult, RunResults } from '../../types'

type SortColumn =
  | 'orderId'
  | 'pOnTime'
  | 'expectedDelayDays'
  | 'q50'
  | 'q90'
  | 'q95'
  | 'q99'
  | 'tailRisk'
  | 'releaseDay'

type SortDirection = 'ascending' | 'descending'

interface SortState {
  column: SortColumn
  direction: SortDirection
}

const DAY_FORMAT = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
})

const SORT_COLUMNS: Array<{ key: SortColumn; label: string }> = [
  { key: 'orderId', label: 'Order' },
  { key: 'pOnTime', label: 'P(on-time)' },
  { key: 'expectedDelayDays', label: 'Expected delay (days)' },
  { key: 'q50', label: 'P50 lead time (days)' },
  { key: 'q90', label: 'P90 lead time (days)' },
  { key: 'q95', label: 'P95 lead time (days)' },
  { key: 'q99', label: 'P99 lead time (days)' },
  { key: 'tailRisk', label: 'P(late)' },
  { key: 'releaseDay', label: 'Recommended release day' },
]

function formatDays(value: number | undefined): string {
  return value === undefined ? 'Not provided' : `${DAY_FORMAT.format(value)} days`
}

function releaseDay(
  order: PerOrderResult,
  deadlineDays: number | undefined,
  targetConfidence: number,
): number | undefined {
  if (deadlineDays === undefined) return undefined
  return (
    deadlineDays -
    interpolateLeadTimeQuantile(order.q, targetConfidence)
  )
}

function formatReleaseDay(day: number | undefined): string {
  if (day === undefined) return 'Unavailable'
  if (day < 0) return `${DAY_FORMAT.format(Math.abs(day))} days before run start`
  return `Day ${DAY_FORMAT.format(day)} from run start`
}

function sortValue(
  order: PerOrderResult,
  column: SortColumn,
  deadlineDays: number | undefined,
  targetConfidence: number,
): number | string | null {
  if (column === 'orderId') return order.orderId
  if (column === 'pOnTime') return order.pOnTime
  if (column === 'expectedDelayDays') {
    return order.expectedDelayDays ?? null
  }
  if (column === 'tailRisk') return 1 - order.pOnTime
  if (column === 'releaseDay') {
    return releaseDay(order, deadlineDays, targetConfidence) ?? null
  }
  return order.q[column.slice(1) as '50' | '90' | '95' | '99']
}

function LoadingSupply() {
  return (
    <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
      Loading supply-chain results…
    </p>
  )
}

function SupplyError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const unavailable = error instanceof ApiError && error.kind === 'unavailable'
  if (unavailable) return <UnavailableState />

  return (
    <section role="alert" className="space-y-3">
      <h1 className="text-2xl font-semibold">Supply results could not be loaded</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        {error instanceof ApiError
          ? error.message
          : 'The supply results could not be loaded.'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-[var(--color-border-subtle)] px-3 py-2 text-sm font-semibold"
      >
        Try again
      </button>
    </section>
  )
}

function SupplyResults({
  results,
  scenario,
  scenarioLoading,
}: {
  results: RunResults
  scenario: ReturnType<typeof useScenario>['data']
  scenarioLoading: boolean
}) {
  const [targetConfidence, setTargetConfidence] = useState(0.95)
  const [sort, setSort] = useState<SortState>({
    column: 'orderId',
    direction: 'ascending',
  })

  const deadlines = new Map(
    (scenario?.config.orders ?? []).map((order) => [
      order.id,
      order.deadlineDays.value,
    ]),
  )

  const rows = [...results.perOrder].sort((left, right) => {
    const leftValue = sortValue(
      left,
      sort.column,
      deadlines.get(left.orderId),
      targetConfidence,
    )
    const rightValue = sortValue(
      right,
      sort.column,
      deadlines.get(right.orderId),
      targetConfidence,
    )
    if (leftValue === null) return rightValue === null ? 0 : 1
    if (rightValue === null) return -1
    const comparison =
      typeof leftValue === 'string' && typeof rightValue === 'string'
        ? leftValue.localeCompare(rightValue)
        : Number(leftValue) - Number(rightValue)
    return sort.direction === 'ascending' ? comparison : -comparison
  })

  function changeSort(column: SortColumn) {
    setSort((current) => ({
      column,
      direction:
        current.column === column && current.direction === 'ascending'
          ? 'descending'
          : 'ascending',
    }))
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Supply Chain</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Order delivery probabilities, lead-time tails, and recommended release timing.
        </p>
      </header>

      <section
        aria-labelledby="release-target-title"
        className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
      >
        <h2 id="release-target-title" className="text-lg font-semibold">
          Recommended order release
        </h2>
        <label
          htmlFor="release-confidence"
          className="block text-sm font-medium"
        >
          Target on-time probability: {formatPercent(targetConfidence, 1)}
        </label>
        <input
          id="release-confidence"
          type="range"
          min={50}
          max={99.9}
          step={0.1}
          value={targetConfidence * 100}
          aria-describedby="release-confidence-help"
          onChange={(event) => {
            const percentage = Number(event.currentTarget.value)
            if (Number.isFinite(percentage)) {
              setTargetConfidence(
                Math.min(0.999, Math.max(0.5, percentage / 100)),
              )
            }
          }}
          className="w-full accent-[var(--color-orange)]"
        />
        <p
          id="release-confidence-help"
          className="text-sm text-[var(--color-dark-slate-light)]"
        >
          Release day is the scenario deadline day minus the interpolated lead
          time, relative to the run start. Dates are relative because the
          scenario stores deadlines as day offsets.
        </p>
      </section>

      <section
        aria-labelledby="per-order-title"
        className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
      >
        <h2 id="per-order-title" className="text-lg font-semibold">
          Per-order risk
        </h2>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          P(late) is 1 − P(on-time) for the scenario deadline. Expected delay is
          shown only when supplied in results.
        </p>
        {scenario === undefined ? (
          <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
            {scenarioLoading
              ? 'Loading scenario deadlines; release days are temporarily unavailable.'
              : 'Scenario deadlines are unavailable; release days cannot be calculated.'}
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Per-order lead-time risk metrics</caption>
            <thead>
              <tr>
                {SORT_COLUMNS.map(({ key, label }) => (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={
                      sort.column === key ? sort.direction : 'none'
                    }
                    className="border-b border-[var(--color-border-subtle)] px-2 py-2 font-semibold"
                  >
                    <button
                      type="button"
                      onClick={() => changeSort(key)}
                      className="whitespace-nowrap underline decoration-transparent underline-offset-4 hover:decoration-current focus:decoration-current"
                    >
                      {label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => {
                const deadline = deadlines.get(order.orderId)
                return (
                  <tr key={order.orderId}>
                    <th
                      scope="row"
                      className="border-b border-[var(--color-border-subtle)] px-2 py-2 font-medium"
                    >
                      {order.orderId}
                    </th>
                    <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                      {formatPercent(order.pOnTime, 1)}
                    </td>
                    <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                      {formatDays(order.expectedDelayDays)}
                    </td>
                    {(['50', '90', '95', '99'] as const).map((level) => (
                      <td
                        key={level}
                        className="border-b border-[var(--color-border-subtle)] px-2 py-2"
                      >
                        {formatDays(order.q[level])}
                      </td>
                    ))}
                    <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                      {formatPercent(1 - order.pOnTime, 1)}
                    </td>
                    <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                      {scenario === undefined
                        ? scenarioLoading
                          ? 'Loading deadline'
                          : 'Unavailable'
                        : formatReleaseDay(
                            releaseDay(order, deadline, targetConfidence),
                          )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <p className="py-4 text-sm text-[var(--color-dark-slate-light)]">
              No per-order results are available for this run.
            </p>
          ) : null}
        </div>
      </section>

      {results.leadTimeHistogram ? (
        <HistogramChart
          title="Lead-time distribution"
          edges={results.leadTimeHistogram.edges}
          counts={results.leadTimeHistogram.counts}
          xAxisTitle="Lead time (days)"
          yAxisTitle="Orders (count)"
          signConvention="Lead-time bins are supplied by the simulation results."
          formatValue={(value) => `${DAY_FORMAT.format(value)} days`}
        />
      ) : (
        <section
          aria-labelledby="lead-time-chart-title"
          className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
        >
          <h2 id="lead-time-chart-title" className="font-semibold">
            Lead-time distribution
          </h2>
          <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
            Lead-time histogram bins are not available for this run.
          </p>
        </section>
      )}
    </div>
  )
}

export function SupplyChainPage() {
  const { runId = '' } = useParams()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runQuery = useRun(userId, runId)
  const run = runQuery.data
  const resultsQuery = useRunResults(
    userId,
    runId,
    run?.status === 'completed',
  )
  const scenarioQuery = useScenario(
    userId,
    run?.scenarioVersionId ?? '',
    run !== undefined,
  )

  if (runQuery.isPending) return <LoadingSupply />
  if (runQuery.isError) {
    return (
      <SupplyError
        error={runQuery.error}
        onRetry={() => void runQuery.refetch()}
      />
    )
  }
  if (!run) return <UnavailableState />

  if (run.status !== 'completed') {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Supply Chain</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Supply results are available after the simulation completes. Current
          run status: {run.status}.
        </p>
        <Link
          to={`/runs/${run.id}/monitor`}
          className="text-sm font-semibold text-[var(--color-orange)] underline"
        >
          Open run monitor
        </Link>
      </section>
    )
  }

  if (resultsQuery.isPending) return <LoadingSupply />
  if (resultsQuery.isError) {
    return (
      <SupplyError
        error={resultsQuery.error}
        onRetry={() => void resultsQuery.refetch()}
      />
    )
  }
  if (!resultsQuery.data) return <UnavailableState />

  return (
    <SupplyResults
      results={resultsQuery.data}
      scenario={scenarioQuery.data}
      scenarioLoading={scenarioQuery.isPending}
    />
  )
}
