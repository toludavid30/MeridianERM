import { Link, useParams } from 'react-router-dom'
import { HistogramChart } from '../../components/charts/HistogramChart'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { useRun, useRunResults } from '../../lib/run-queries'
import { useAuthStore } from '../../stores/auth'
import type { RunResults } from '../../types'

const multiplierFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 3,
})

function LoadingEnergy() {
  return (
    <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
      Loading energy results…
    </p>
  )
}

function EnergyError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  if (error instanceof ApiError && error.kind === 'unavailable') {
    return <UnavailableState />
  }

  return (
    <section role="alert" className="space-y-3">
      <h1 className="text-2xl font-semibold">Energy results could not be loaded</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        {error instanceof ApiError
          ? error.message
          : 'The energy results could not be loaded.'}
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

function NetLoadPercentiles({
  groups,
}: {
  groups: NonNullable<RunResults['energy']>['netLoadPercentiles']
}) {
  return (
    <section aria-labelledby="net-load-percentiles-title" className="space-y-4">
      <div>
        <h2 id="net-load-percentiles-title" className="text-lg font-semibold">
          Net-load percentiles
        </h2>
        <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
          Percentiles are reported by balancing authority from the completed run.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <div
            key={group.balancingAuthority}
            className="overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
          >
            <table className="w-full border-collapse text-left text-sm">
              <caption className="mb-2 text-left font-semibold">
                {group.balancingAuthority}
              </caption>
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="border-b border-[var(--color-border-subtle)] px-2 py-2"
                  >
                    Percentile
                  </th>
                  <th
                    scope="col"
                    className="border-b border-[var(--color-border-subtle)] px-2 py-2"
                  >
                    Net load (MWh)
                  </th>
                </tr>
              </thead>
              <tbody>
                {group.values.map((value) => (
                  <tr key={value.percentile}>
                    <th
                      scope="row"
                      className="border-b border-[var(--color-border-subtle)] px-2 py-2 font-medium"
                    >
                      P{value.percentile}
                    </th>
                    <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                      {value.netLoadMwh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  )
}

function EnergyResults({ results }: { results: RunResults }) {
  const energy = results.energy
  if (!energy) {
    return (
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Energy</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Energy result slices are not available for this run.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Energy</h1>
        <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
          Quarterly energy-cost exposure and net-load stress percentiles from this run.
        </p>
      </header>

      <HistogramChart
        title="Quarterly energy-cost multiplier distribution"
        edges={energy.quarterlyCostMultiplier.edges}
        counts={energy.quarterlyCostMultiplier.counts}
        xAxisTitle="Energy cost multiplier (× baseline)"
        yAxisTitle="Simulated quarters (count)"
        signConvention="Higher multipliers represent higher energy costs relative to baseline; bins are supplied by run results."
        formatValue={(value) => `${multiplierFormat.format(value)}×`}
      />

      <NetLoadPercentiles groups={energy.netLoadPercentiles} />
    </div>
  )
}

export default function EnergyPage() {
  const { runId = '' } = useParams()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runQuery = useRun(userId, runId)
  const resultsQuery = useRunResults(
    userId,
    runId,
    runQuery.data?.status === 'completed',
  )

  if (runQuery.isPending) return <LoadingEnergy />
  if (runQuery.isError) {
    return (
      <EnergyError
        error={runQuery.error}
        onRetry={() => void runQuery.refetch()}
      />
    )
  }
  if (!runQuery.data) return <UnavailableState />

  if (runQuery.data.status !== 'completed') {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Energy</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Energy results are available after the simulation completes. Current
          run status: {runQuery.data.status}.
        </p>
        <Link
          to={`/runs/${runQuery.data.id}/monitor`}
          className="text-sm font-semibold text-[var(--color-orange)] underline"
        >
          Open run monitor
        </Link>
      </section>
    )
  }

  if (resultsQuery.isPending) return <LoadingEnergy />
  if (resultsQuery.isError) {
    return (
      <EnergyError
        error={resultsQuery.error}
        onRetry={() => void resultsQuery.refetch()}
      />
    )
  }
  if (!resultsQuery.data) return <UnavailableState />

  return <EnergyResults results={resultsQuery.data} />
}
