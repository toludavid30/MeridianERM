import { AssumptionsResponseSchema } from '@meridian/contracts'
import { useMutation } from '@tanstack/react-query'
import { useMemo, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AssumptionBadge } from '../../components/badges/AssumptionBadge'
import { UnavailableState } from '../../components/UnavailableState'
import { ApiError, apiGet } from '../../lib/api-client'
import { formatDateTime } from '../../lib/format'
import { RunIdSchema } from '../../lib/ids'
import {
  useCompletedRuns,
  useRun,
  useRunResults,
} from '../../lib/run-queries'
import { useAuthStore } from '../../stores/auth'
import type {
  CalibrationFitGroup,
  CalibrationValidation,
  DataQualityResponse,
  DataSource,
  QualityStats,
} from '../../types'
import {
  CalibrationFitChart,
  CalibrationQQChart,
} from './MethodsCharts'
import {
  useMethodAssumptions,
  useMethodCalibration,
  useMethodQuality,
  useMethodSources,
} from './methods-queries'

const METRIC_ANCHORS = [
  {
    id: 'var',
    title: 'VaR (value at risk)',
    body: 'The loss that is not exceeded in 95% (VaR95) or 99% (VaR99) of simulated quarters. The 95% interval reported with VaR99 comes from the engine’s batch resampling.',
  },
  {
    id: 'cvar',
    title: 'CVaR (expected shortfall)',
    body: 'The mean loss across the worst 5% of simulated quarters (CVaR95) or the worst 1% (CVaR99).',
  },
  {
    id: 'p-miss',
    title: 'P(earnings miss)',
    body: 'The share of simulated quarters whose earnings fall below the earnings-miss threshold.',
  },
] as const

const LIMITATIONS = [
  'GBM and lognormal tails are lighter than real crisis tails; real extremes are likely worse.',
  'Disruption probabilities and severities are expert assumptions, not estimates from this dataset.',
  'A single systemic factor captures common stress but not regional clusters.',
  'The company is fictional; absolute dollar figures illustrate the method.',
  'Historical stationarity is assumed; regime changes are not modeled.',
] as const

function safeHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function SafeExternalUrl({ value }: { value: string }) {
  const href = safeHttpsUrl(value)
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all underline decoration-[var(--color-orange)] underline-offset-4"
    >
      {value}
    </a>
  ) : (
    <span className="break-all">{value}</span>
  )
}

function SectionLoading({ label }: { label: string }) {
  return (
    <p role="status" className="text-sm text-[var(--color-dark-slate-light)]">
      {label}
    </p>
  )
}

function SectionError({ error }: { error: unknown }) {
  if (error instanceof ApiError && error.kind === 'unavailable') {
    return <UnavailableState />
  }
  return (
    <p role="alert" className="text-sm text-[var(--color-status-danger)]">
      {error instanceof ApiError ? error.message : 'This data could not be loaded.'}
    </p>
  )
}

function CardSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="space-y-4 scroll-mt-6"
    >
      <h2 id={`${id}-title`} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function SourceTable({ sources }: { sources: DataSource[] }) {
  if (sources.length === 0) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">No sources reported.</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)]">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Data sources, licenses, and retrieval dates</caption>
        <thead>
          <tr>
            {['Source', 'Status', 'Retrieved', 'Source URL', 'License', 'License URL', 'License checked'].map((heading) => (
              <th
                key={heading}
                scope="col"
                className="border-b border-[var(--color-border-subtle)] px-3 py-2 font-semibold"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sources.map((source) => (
            <tr key={source.id}>
              <th scope="row" className="border-b border-[var(--color-border-subtle)] px-3 py-2 font-medium">
                {source.name}
              </th>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">{source.status}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                {source.retrievedAt ? formatDateTime(source.retrievedAt) : 'Not reported'}
              </td>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                {source.url ? <SafeExternalUrl value={source.url} /> : 'Not reported'}
              </td>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                {source.license?.text ?? 'Not reported'}
              </td>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                {source.license?.url ? <SafeExternalUrl value={source.license.url} /> : 'Not reported'}
              </td>
              <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                {source.license?.retrieved ? formatDateTime(source.license.retrieved) : 'Not reported'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CleaningStatsTable({
  before,
  after,
}: {
  before: Record<string, QualityStats> | undefined
  after: Record<string, QualityStats> | undefined
}) {
  if (!before && !after) {
    return (
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Before/after cleaning statistics are not reported for this batch.
      </p>
    )
  }

  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="text-left font-semibold">Cleaning statistics (before / after)</caption>
        <thead>
          <tr>
            {['Field', 'Mean before', 'Mean after', 'Std. dev. before', 'Std. dev. after', 'P99 before', 'P99 after'].map((heading) => (
              <th key={heading} scope="col" className="border-b border-[var(--color-border-subtle)] px-2 py-2">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => (
            <tr key={field}>
              <th scope="row" className="border-b border-[var(--color-border-subtle)] px-2 py-2 font-medium">{field}</th>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{before?.[field]?.mean ?? '—'}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{after?.[field]?.mean ?? '—'}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{before?.[field]?.std ?? '—'}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{after?.[field]?.std ?? '—'}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{before?.[field]?.p99 ?? '—'}</td>
              <td className="border-b border-[var(--color-border-subtle)] px-2 py-2">{after?.[field]?.p99 ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function QualityReport({ report }: { report: DataQualityResponse }) {
  return (
    <article className="space-y-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4">
      <h3 className="font-semibold">Ingestion batch {report.batchId}</h3>
      {report.stages.length > 0 ? (
        <ol aria-label={`Pipeline stages for batch ${report.batchId}`} className="flex flex-col gap-2 md:flex-row md:items-stretch">
          {report.stages.map((stage, index) => (
            <li key={`${stage.name}-${index}`} className="flex min-w-0 flex-1 items-stretch gap-2">
              <div className="min-w-0 flex-1 rounded-md border border-[var(--color-border-subtle)] p-3">
                <h4 className="font-semibold">{stage.name}</h4>
                <p className="mt-1 text-sm">Rows in: {stage.rowsIn}</p>
                <p className="text-sm">Rows out: {stage.rowsOut}</p>
                <h5 className="mt-2 text-xs font-semibold uppercase">Rejected by reason</h5>
                {Object.keys(stage.rejected).length > 0 ? (
                  <ul className="mt-1 space-y-1 text-sm">
                    {Object.entries(stage.rejected).map(([reason, count]) => (
                      <li key={reason}>{reason}: {count}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">None reported</p>
                )}
              </div>
              {index < report.stages.length - 1 ? (
                <span aria-hidden="true" className="hidden self-center text-lg md:block">→</span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-[var(--color-dark-slate-light)]">No pipeline stages reported.</p>
      )}
      <CleaningStatsTable before={report.before} after={report.after} />
    </article>
  )
}

function CalibrationSummary({
  fitGroups,
}: {
  fitGroups: CalibrationFitGroup[]
}) {
  if (fitGroups.length === 0) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">No per-group fit data reported.</p>
  }

  return (
    <div className="space-y-6">
      {fitGroups.map((group) => (
        <article key={`${group.group.mode}-${group.group.region}`} className="space-y-4 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4">
          <header>
            <h3 className="font-semibold">{group.group.mode} · {group.group.region}</h3>
            <p className="text-sm text-[var(--color-dark-slate-light)]">
              {group.n} observations · best fit: {group.best.dist} · AIC {group.best.aic} · KS {group.best.ks}
            </p>
            {group.holdout ? (
              <p className="text-sm">Holdout P90 coverage: {(group.holdout.p90Coverage * 100).toFixed(1)}% across {group.holdout.n} observations</p>
            ) : null}
            {group.fallbackFrom ? (
              <p className="text-sm">Pooled from parent group: {group.fallbackFrom}</p>
            ) : null}
          </header>
          <div className="grid gap-4 xl:grid-cols-2">
            {group.histogram && group.fittedPdf ? (
              <CalibrationFitChart group={group} />
            ) : (
              <p className="text-sm text-[var(--color-dark-slate-light)]">
                Histogram and fitted PDF are not reported for this group.
              </p>
            )}
            {group.qqPlot ? (
              <CalibrationQQChart group={group} />
            ) : (
              <p className="text-sm text-[var(--color-dark-slate-light)]">
                QQ plot points are not reported for this group.
              </p>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

function ValidationResults({
  validation,
}: {
  validation: CalibrationValidation | undefined
}) {
  if (!validation) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">Validation results are not reported.</p>
  }

  const rows = [
    validation.coverage
      ? {
          name: 'Lead-time P90 coverage',
          result: `${(validation.coverage.p90Coverage * 100).toFixed(1)}% across ${validation.coverage.observations} observations; target 90% ± 3 percentage points.`,
          status: validation.coverage.status,
        }
      : null,
    validation.backtest
      ? {
          name: 'Market VaR backtest',
          result: `${validation.backtest.exceptions} exceptions in ${validation.backtest.observations} observations; Kupiec POF p-value ${validation.backtest.pValue}. Target p > 0.05.`,
          status: validation.backtest.status,
        }
      : null,
    validation.convergence
      ? {
          name: 'Simulation convergence',
          result: `${validation.convergence.batches} batches; VaR99 standard error ${validation.convergence.var99StdErr}.`,
          status: validation.convergence.status,
        }
      : null,
    validation.reproducibility
      ? {
          name: 'Reproducibility',
          result: validation.reproducibility.checked
            ? validation.reproducibility.identical === undefined
              ? 'Check completed; outcome not reported.'
              : validation.reproducibility.identical
                ? 'Repeated runs produced identical results.'
                : 'Repeated runs did not produce identical results.'
            : 'Check not run.',
          status: validation.reproducibility.status,
        }
      : null,
  ].filter((row): row is NonNullable<typeof row> => row !== null)

  if (rows.length === 0) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">No validation checks reported.</p>
  }

  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {rows.map((row) => (
        <li key={row.name} className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{row.name}</h3>
            {row.status ? <span className="rounded-full bg-[var(--color-flash-white)] px-2 py-0.5 text-xs uppercase">{row.status.replace('_', ' ')}</span> : null}
          </div>
          <p className="mt-1 text-sm text-[var(--color-dark-slate-light)]">{row.result}</p>
        </li>
      ))}
    </ul>
  )
}

function AssumptionsTable({
  assumptions,
  onExport,
  exporting,
  exportError,
}: {
  assumptions: NonNullable<ReturnType<typeof useMethodAssumptions>['data']>['items']
  onExport: () => void
  exporting: boolean
  exportError: unknown
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--color-dark-slate-light)]">
          Registry values are assumptions, not measurements from the source data.
        </p>
        <button
          type="button"
          onClick={onExport}
          disabled={exporting}
          className="rounded-md bg-[var(--color-dark-slate)] px-3 py-2 text-sm font-semibold text-[var(--color-surface-pure)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {exporting ? 'Preparing JSON…' : 'Export assumptions JSON'}
        </button>
      </div>
      {exportError ? (
        <p role="alert" className="text-sm text-[var(--color-status-danger)]">
          {exportError instanceof ApiError ? exportError.message : 'The assumptions export could not be prepared.'}
        </p>
      ) : null}
      {assumptions.length === 0 ? (
        <p className="text-sm text-[var(--color-dark-slate-light)]">No assumptions are registered.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)]">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Assumption registry</caption>
            <thead>
              <tr>
                {['Parameter', 'Value', 'Rationale', 'Source', 'Updated'].map((heading) => (
                  <th key={heading} scope="col" className="border-b border-[var(--color-border-subtle)] px-3 py-2">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {assumptions.map((assumption) => (
                <tr key={assumption.id}>
                  <th scope="row" className="border-b border-[var(--color-border-subtle)] px-3 py-2 font-medium">
                    <span className="flex flex-wrap items-center gap-2">
                      {assumption.key}
                      <AssumptionBadge assumptionId={assumption.id} />
                    </span>
                  </th>
                  <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">
                    {String(assumption.value)} {assumption.unit}
                  </td>
                  <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">{assumption.rationale ?? 'Not reported'}</td>
                  <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">{assumption.source}</td>
                  <td className="border-b border-[var(--color-border-subtle)] px-3 py-2">{formatDateTime(assumption.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function latestCompletedRun(
  runs: NonNullable<ReturnType<typeof useCompletedRuns>['data']>['items'],
) {
  return runs
    .filter((run) => run.status === 'completed')
    .slice()
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0]
}

function LineageDetails({
  runId,
  requestedRunId,
  userId,
}: {
  runId: string | null
  requestedRunId: string | null
  userId: string | null
}) {
  const runQuery = useRun(userId, runId ?? '', runId !== null)
  const resultsQuery = useRunResults(
    userId,
    runId ?? '',
    runId !== null && runQuery.data?.status === 'completed',
  )

  if (requestedRunId !== null && !runId) {
    return <p role="status">The requested run lineage is unavailable.</p>
  }
  if (!runId) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">No completed run is available for lineage.</p>
  }
  if (runQuery.isPending) {
    return <SectionLoading label="Loading run lineage…" />
  }
  if (runQuery.isError) return <SectionError error={runQuery.error} />
  if (!runQuery.data) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">Run lineage is not available.</p>
  }
  if (runQuery.data.status !== 'completed') {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">Lineage results are available after the run completes.</p>
  }
  if (resultsQuery.isPending) {
    return <SectionLoading label="Loading run results…" />
  }
  if (resultsQuery.isError) return <SectionError error={resultsQuery.error} />
  if (!resultsQuery.data) {
    return <p className="text-sm text-[var(--color-dark-slate-light)]">Run lineage is not available.</p>
  }

  const lineage = [
    { label: 'Run', value: runQuery.data.id },
    { label: 'Scenario version', value: runQuery.data.scenarioVersionId },
    { label: 'Snapshot', value: resultsQuery.data.provenance.snapshotId },
    { label: 'Engine version', value: resultsQuery.data.provenance.engineVersion },
    { label: 'Seed', value: resultsQuery.data.provenance.seed },
  ]

  return (
    <ol className="grid gap-3 md:grid-cols-5">
      {lineage.map((item, index) => (
        <li key={item.label} className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 flex-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-3">
            <h3 className="text-xs font-semibold uppercase text-[var(--color-dark-slate-light)]">{item.label}</h3>
            <p className="mt-1 break-all font-mono text-sm">{item.value}</p>
          </div>
          {index < lineage.length - 1 ? <span aria-hidden="true" className="hidden md:inline">→</span> : null}
        </li>
      ))}
    </ol>
  )
}

function LineageSection({
  requestedRunId,
  userId,
}: {
  requestedRunId: string | null
  userId: string | null
}) {
  const hasRequestedRunId = requestedRunId !== null
  const validRequestedRunId =
    requestedRunId && RunIdSchema.safeParse(requestedRunId).success
      ? requestedRunId
      : null
  const runsQuery = useCompletedRuns(userId, !hasRequestedRunId)
  const defaultRun = useMemo(
    () => latestCompletedRun(runsQuery.data?.items ?? []),
    [runsQuery.data?.items],
  )
  const selectedRunId = validRequestedRunId ?? (!hasRequestedRunId ? defaultRun?.id ?? null : null)

  return (
    <CardSection id="lineage" title="Run lineage">
      {!hasRequestedRunId && runsQuery.isPending ? (
        <SectionLoading label="Finding the latest completed run…" />
      ) : null}
      {!hasRequestedRunId && runsQuery.isError ? <SectionError error={runsQuery.error} /> : null}
      {!hasRequestedRunId && !runsQuery.isPending && !runsQuery.isError ? (
        <LineageDetails
          runId={selectedRunId}
          requestedRunId={requestedRunId}
          userId={userId}
        />
      ) : null}
      {hasRequestedRunId ? (
        <LineageDetails
          runId={selectedRunId}
          requestedRunId={requestedRunId}
          userId={userId}
        />
      ) : null}
    </CardSection>
  )
}

function ProvenanceAnchors() {
  const anchors = [
    {
      id: 'scenario-version',
      title: 'Scenario version',
      body: 'The immutable scenario configuration used to create the run.',
    },
    {
      id: 'snapshot',
      title: 'Snapshot',
      body: 'The immutable data snapshot that fed every simulation in the run.',
    },
    {
      id: 'engine',
      title: 'Engine version',
      body: 'The engine build and contract version that produced the results.',
    },
    {
      id: 'seed',
      title: 'Seed',
      body: 'Seed for the pseudo-random streams. The same seed and config reproduce the run.',
    },
    {
      id: 'iterations',
      title: 'Iterations',
      body: 'The number of simulated quarters in the run.',
    },
  ] as const

  return (
    <CardSection id="provenance" title="Provenance definitions">
      <dl className="grid gap-3 md:grid-cols-2">
        {anchors.map((anchor) => (
          <div
            key={anchor.id}
            id={anchor.id}
            className="scroll-mt-6 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
          >
            <dt className="font-semibold">{anchor.title}</dt>
            <dd className="mt-1 text-sm text-[var(--color-dark-slate-light)]">{anchor.body}</dd>
          </div>
        ))}
      </dl>
    </CardSection>
  )
}

export function MethodsPage() {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const [searchParams] = useSearchParams()
  const requestedRunId = searchParams.get('runId')
  const sourcesQuery = useMethodSources(userId)
  const qualityQuery = useMethodQuality(userId)
  const calibrationQuery = useMethodCalibration(userId)
  const assumptionsQuery = useMethodAssumptions(userId)
  const exportMutation = useMutation({
    mutationFn: async () => {
      const data = await apiGet('/assumptions/export', AssumptionsResponseSchema)
      const blobUrl = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      )
      const anchor = document.createElement('a')
      anchor.href = blobUrl
      anchor.download = 'assumptions.json'
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
    },
  })

  return (
    <section className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold">Data &amp; Methods</h1>
        <p className="mt-2 text-sm text-[var(--color-dark-slate-light)]">
          Sources, quality checks, calibration, assumptions and result lineage.
        </p>
      </header>

      <CardSection id="sources" title="Data sources and licenses">
        {sourcesQuery.isPending ? <SectionLoading label="Loading data sources…" /> : null}
        {sourcesQuery.isError ? <SectionError error={sourcesQuery.error} /> : null}
        {sourcesQuery.data ? <SourceTable sources={sourcesQuery.data.items} /> : null}
      </CardSection>

      <CardSection id="pipeline" title="Data-quality pipeline">
        {qualityQuery.isPending ? <SectionLoading label="Loading data-quality reports…" /> : null}
        {qualityQuery.isError ? <SectionError error={qualityQuery.error} /> : null}
        {qualityQuery.data?.items.length === 0 ? (
          <p className="text-sm text-[var(--color-dark-slate-light)]">No data-quality reports are available.</p>
        ) : null}
        <div className="space-y-4">
          {qualityQuery.data?.items.map((report) => (
            <QualityReport key={report.batchId} report={report} />
          ))}
        </div>
      </CardSection>

      <CardSection id="calibration" title="Calibration">
        {calibrationQuery.isPending ? <SectionLoading label="Loading calibration results…" /> : null}
        {calibrationQuery.isError ? <SectionError error={calibrationQuery.error} /> : null}
        {calibrationQuery.data ? (
          <div className="space-y-5">
            <p className="text-sm">
              Snapshot {calibrationQuery.data.snapshotId} · {calibrationQuery.data.calibrated ? 'calibrated' : 'not calibrated'} · Version {calibrationQuery.data.version} · {calibrationQuery.data.groups} groups · {calibrationQuery.data.fallbackCount} pooled fallbacks
            </p>
            <CalibrationSummary fitGroups={calibrationQuery.data.fitGroups ?? []} />
          </div>
        ) : null}
      </CardSection>

      <CardSection id="assumptions" title="Assumption registry">
        {assumptionsQuery.isPending ? <SectionLoading label="Loading assumptions…" /> : null}
        {assumptionsQuery.isError ? <SectionError error={assumptionsQuery.error} /> : null}
        {assumptionsQuery.data ? (
          <AssumptionsTable
            assumptions={assumptionsQuery.data.items}
            onExport={() => exportMutation.mutate()}
            exporting={exportMutation.isPending}
            exportError={exportMutation.error}
          />
        ) : null}
      </CardSection>

      <CardSection id="validation" title="Validation results">
        {calibrationQuery.data ? (
          <ValidationResults validation={calibrationQuery.data.validation} />
        ) : calibrationQuery.isError ? (
          <SectionError error={calibrationQuery.error} />
        ) : calibrationQuery.isPending ? (
          <SectionLoading label="Loading validation results…" />
        ) : (
          <ValidationResults validation={undefined} />
        )}
      </CardSection>

      <LineageSection requestedRunId={requestedRunId} userId={userId} />

      <CardSection id="limitations" title="Model limitations">
        <ul className="list-disc space-y-2 pl-5 text-sm text-[var(--color-dark-slate-light)]">
          {LIMITATIONS.map((limitation) => <li key={limitation}>{limitation}</li>)}
        </ul>
      </CardSection>

      <CardSection id="metric-definitions" title="Metric definitions">
        <dl className="space-y-3">
          {METRIC_ANCHORS.map((anchor) => (
            <div
              key={anchor.id}
              id={anchor.id}
              className="scroll-mt-6 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4"
            >
              <dt className="font-semibold">{anchor.title}</dt>
              <dd className="mt-1 text-sm text-[var(--color-dark-slate-light)]">{anchor.body}</dd>
            </div>
          ))}
        </dl>
      </CardSection>

      <ProvenanceAnchors />
      <p className="text-sm">
        <Link to="/overview" className="font-semibold text-[var(--color-orange)] underline">
          Return to Overview
        </Link>
      </p>
    </section>
  )
}
