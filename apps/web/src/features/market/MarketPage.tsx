import { Link, useParams } from 'react-router-dom'
import { FanChart } from '../../components/charts/FanChart'
import { HeatmapMatrix } from '../../components/charts/HeatmapMatrix'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { useRun, useRunResults } from '../../lib/run-queries'
import { useAuthStore } from '../../stores/auth'
import type { RunResults } from '../../types'

function LoadingMarket() {
  return (
    <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
      Loading market results…
    </p>
  )
}

function MarketError({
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
      <h1 className="text-2xl font-semibold">Market results could not be loaded</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        {error instanceof ApiError
          ? error.message
          : 'The market results could not be loaded.'}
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

function MarketResults({ results }: { results: RunResults }) {
  const market = results.market
  if (!market) {
    return (
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold">Market</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Market result slices are not available for this run.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Market</h1>
        <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
          Market-factor percentile paths and their reported correlation matrix.
        </p>
      </header>

      <section aria-labelledby="market-factor-fans-title" className="space-y-4">
        <div>
          <h2 id="market-factor-fans-title" className="text-lg font-semibold">
            Factor fan charts
          </h2>
          <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">
            Percentile paths are supplied by the completed run; no iteration samples are loaded.
          </p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {market.factorFans.map((factor) => (
            <FanChart
              key={factor.symbol}
              title={`${factor.symbol} factor fan`}
              xValues={factor.xValues}
              bands={factor.bands}
              xAxisTitle="Trading day (count)"
              yAxisTitle={`${factor.symbol} (${factor.unit})`}
              signConvention="Factor percentiles are reported by the simulation results."
            />
          ))}
        </div>
      </section>

      <HeatmapMatrix
        title="Market-factor correlation"
        factors={market.correlation.factors}
        matrix={market.correlation.matrix}
        signConvention="Each cell is the run's reported pairwise correlation coefficient."
      />
    </div>
  )
}

export default function MarketPage() {
  const { runId = '' } = useParams()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const runQuery = useRun(userId, runId)
  const resultsQuery = useRunResults(
    userId,
    runId,
    runQuery.data?.status === 'completed',
  )

  if (runQuery.isPending) return <LoadingMarket />
  if (runQuery.isError) {
    return (
      <MarketError
        error={runQuery.error}
        onRetry={() => void runQuery.refetch()}
      />
    )
  }
  if (!runQuery.data) return <UnavailableState />

  if (runQuery.data.status !== 'completed') {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Market</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Market results are available after the simulation completes. Current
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

  if (resultsQuery.isPending) return <LoadingMarket />
  if (resultsQuery.isError) {
    return (
      <MarketError
        error={resultsQuery.error}
        onRetry={() => void resultsQuery.refetch()}
      />
    )
  }
  if (!resultsQuery.data) return <UnavailableState />

  return <MarketResults results={resultsQuery.data} />
}
