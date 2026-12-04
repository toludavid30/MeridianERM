import { useEffect } from 'react'
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'
import { HistogramChart } from '../../components/charts/HistogramChart'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError } from '../../lib/api-client'
import { formatCurrency, formatDateTime } from '../../lib/format'
import { parseIdsParam, type ParseIdsResult } from '../../lib/ids'
import { useCompareRuns, useRuns } from '../../lib/run-queries'
import { useAuthStore } from '../../stores/auth'
import type { CompareResult, RunResponse } from '../../types'

const EMPTY_RUNS: RunResponse[] = []
const EMPTY_IDS: string[] = []
const BASE_RISK_METRICS = new Set(['var95', 'var99', 'cvar95', 'cvar99'])

function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'unavailable'
}

function SelectionPrompt({ invalid }: { invalid: boolean }) {
  return (
    <section className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-5">
      <h2 className="text-lg font-semibold">Select runs to compare</h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Choose two or three completed runs. The comparison URL keeps your
        selection shareable.
      </p>
      {invalid ? (
        <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
          The current selection is invalid. Choose runs below to replace it.
        </p>
      ) : null}
    </section>
  )
}

function RunPicker({
  runs,
  selectedIds,
  loading,
  error,
  onToggle,
}: {
  runs: RunResponse[]
  selectedIds: readonly string[]
  loading: boolean
  error: unknown
  onToggle: (runId: string, checked: boolean) => void
}) {
  if (loading) {
    return (
      <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
        Loading your runs…
      </p>
    )
  }

  if (error) {
    return (
      <p role="alert" className="text-sm text-[var(--color-status-danger)]">
        {error instanceof ApiError
          ? error.message
          : 'Your runs could not be loaded.'}
      </p>
    )
  }

  if (runs.length === 0) {
    return (
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        No runs are available yet. Start a simulation before comparing results.
      </p>
    )
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Your runs</legend>
      <div className="max-h-72 space-y-2 overflow-y-auto">
        {runs.map((run) => {
          const selected = selectedIds.includes(run.id)
          const disabled =
            run.status !== 'completed' ||
            (!selected && selectedIds.length >= 3)
          return (
            <div
              key={run.id}
              className="flex items-start gap-3 rounded-md border border-[var(--color-border-subtle)] p-3 text-sm"
            >
              <input
                id={`compare-run-${run.id}`}
                type="checkbox"
                checked={selected}
                disabled={disabled}
                onChange={(event) => onToggle(run.id, event.currentTarget.checked)}
                className="mt-0.5 accent-[var(--color-orange)]"
              />
              <label
                htmlFor={`compare-run-${run.id}`}
                className="min-w-0 cursor-pointer"
              >
                <span className="block font-medium">
                  {formatDateTime(run.createdAt)} · {run.status}
                </span>
                <span className="block break-all font-mono text-xs text-[var(--color-dark-slate-light)]">
                  {run.id}
                </span>
              </label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function CompareError({ error }: { error: unknown }) {
  if (isUnavailable(error)) return <UnavailableState />

  return (
    <section role="alert" className="space-y-3">
      <h2 className="text-lg font-semibold">Comparison could not be loaded</h2>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        {error instanceof ApiError
          ? error.message
          : 'The comparison could not be loaded.'}
      </p>
    </section>
  )
}

function sameEdges(left: number[], right: number[]): boolean {
  return (
    left.length === right.length &&
    left.every((edge, index) => edge === right[index])
  )
}

function metricLabel(metric: string): string {
  const known: Record<string, string> = {
    var95: 'ΔVaR95',
    var99: 'ΔVaR99',
    cvar95: 'ΔCVaR95',
    cvar99: 'ΔCVaR99',
  }
  return known[metric] ?? metric
}

function formatDelta(metric: string, value: number): string {
  if (BASE_RISK_METRICS.has(metric)) return formatCurrency(value)
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(value)
}

function CompareResults({
  comparison,
  selectedIds,
  runs,
}: {
  comparison: CompareResult
  selectedIds: readonly string[]
  runs: RunResponse[]
}) {
  const baseline = comparison.runs[0]
  if (!baseline) return null
  const incompatible = comparison.runs.some(
    (run) =>
      !sameEdges(baseline.histogram.edges, run.histogram.edges) ||
      run.histogram.counts.length !== baseline.histogram.counts.length,
  )

  if (incompatible) {
    return (
      <section
        role="alert"
        className="space-y-2 rounded-lg border-l-4 border-[var(--color-status-danger)] bg-[var(--color-surface-pure)] p-4"
      >
        <h2 className="font-semibold">Histograms cannot be overlaid</h2>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          The selected runs have different histogram bins. The client will not
          rebin results.
        </p>
        <p className="font-mono text-sm">contract: common bin edges</p>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Gateway requirement: return the same histogram bin edges for every
          run in a comparison.
        </p>
      </section>
    )
  }

  const labels = comparison.runs.map((run, index) => {
    const listRun = runs.find((candidate) => candidate.id === run._id)
    const selectedIndex = selectedIds.indexOf(run._id)
    return listRun
      ? `Run ${selectedIndex >= 0 ? selectedIndex + 1 : index + 1} · ${formatDateTime(listRun.createdAt)}`
      : `Run ${index + 1}`
  })

  const histogramSeries = comparison.runs.map((run, index) => ({
    label: labels[index] ?? `Run ${index + 1}`,
    counts: run.histogram.counts,
  }))

  return (
    <div className="space-y-6">
      <HistogramChart
        title="Overlaid earnings shortfall distributions"
        edges={baseline.histogram.edges}
        counts={baseline.histogram.counts}
        series={histogramSeries}
        var95={undefined}
        var99={undefined}
        xAxisTitle="Earnings shortfall (USD per quarter)"
        yAxisTitle="Simulated quarters (count)"
        signConvention="Loss is positive; earnings impact is negative."
        formatValue={formatCurrency}
      />

      <section
        aria-labelledby="compare-deltas-title"
        className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
      >
        <h2 id="compare-deltas-title" className="text-lg font-semibold">
          Risk and named mitigation deltas
        </h2>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Deltas are supplied by the comparison endpoint; values are not
          recalculated in the browser.
        </p>
        {comparison.deltas.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Risk and mitigation deltas by run</caption>
              <thead>
                <tr>
                  <th scope="col" className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                    Metric / mitigation
                  </th>
                  <th scope="col" className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                    Run
                  </th>
                  <th scope="col" className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                    Delta value
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparison.deltas.map((delta, index) => {
                  const runIndex = selectedIds.indexOf(delta.runId)
                  return (
                    <tr key={`${delta.runId}-${delta.metric}-${index}`}>
                      <th scope="row" className="border-b border-[var(--color-border-subtle)] px-2 py-2 font-medium">
                        {metricLabel(delta.metric)}
                        {!BASE_RISK_METRICS.has(delta.metric) ? (
                          <span className="ml-2 text-xs text-[var(--color-dark-slate-light)]">
                            Mitigation
                          </span>
                        ) : null}
                      </th>
                      <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                        {runIndex < 0 ? 'Comparison baseline' : labels[runIndex]}
                      </td>
                      <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                        {formatDelta(delta.metric, delta.value)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[var(--color-dark-slate-light)]">
            No risk or named mitigation deltas were returned.
          </p>
        )}
      </section>
    </div>
  )
}

export function ComparePage() {
  const parsed = useLoaderData<ParseIdsResult>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const invalid = 'error' in parsed
  const selectedIds = invalid ? EMPTY_IDS : parsed.ids
  const selectionReady = !invalid
  const runQuery = useRuns(userId, selectionReady)
  const comparisonQuery = useCompareRuns(
    userId,
    selectedIds,
    selectionReady && selectedIds.length >= 2 && selectedIds.length <= 3,
  )

  useEffect(() => {
    if (invalid) return
    const raw = searchParams.get('ids')
    const canonical = selectedIds.join(',')
    if (raw !== null && raw !== canonical) {
      setSearchParams({ ids: canonical }, { replace: true })
    }
  }, [invalid, searchParams, selectedIds, setSearchParams])

  function updateSelection(runId: string, checked: boolean) {
    const next = checked
      ? [...selectedIds, runId]
      : selectedIds.filter((selectedId) => selectedId !== runId)
    const parsedNext = parseIdsParam(next.join(','))
    if ('error' in parsedNext) return
    const query = new URLSearchParams()
    if (parsedNext.ids.length > 0) {
      query.set('ids', parsedNext.ids.join(','))
    }
    navigate(
      { pathname: '/compare', search: query.toString() },
      { replace: false },
    )
  }

  const listedRuns = runQuery.data?.items ?? EMPTY_RUNS
  const selectedCount = selectedIds.length
  const prompt = invalid || selectedCount < 2 || selectedCount > 3

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Compare</h1>
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Compare two or three completed runs using server summaries and
          histogram bins.
        </p>
      </header>

      <section
        aria-label="Run selection"
        className="space-y-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
      >
        {prompt ? <SelectionPrompt invalid={invalid} /> : null}
        <RunPicker
          runs={listedRuns}
          selectedIds={selectedIds}
          loading={selectionReady && runQuery.isPending}
          error={selectionReady ? runQuery.error : null}
          onToggle={updateSelection}
        />
        {selectedCount > 0 && selectedCount < 2 && !invalid ? (
          <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
            Select one more completed run to compare.
          </p>
        ) : null}
      </section>

      {!prompt && comparisonQuery.isPending ? (
        <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
          Loading comparison…
        </p>
      ) : null}

      {!prompt && comparisonQuery.isError ? (
        <CompareError error={comparisonQuery.error} />
      ) : null}

      {!prompt && comparisonQuery.data ? (
        <CompareResults
          comparison={comparisonQuery.data}
          selectedIds={selectedIds}
          runs={listedRuns}
        />
      ) : null}

      <Link
        to="/overview"
        className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
      >
        Back to Overview
      </Link>
    </div>
  )
}
