import { ContributionBar } from '../../components/charts/ContributionBar'
import { HistogramChart } from '../../components/charts/HistogramChart'
import {
  formatCount,
  formatCurrency,
  formatCurrencyCompact,
} from '../../lib/format'
import type { RunResults } from '../../types'
import { KpiGrid } from './KpiGrid'
import { ProvenancePanel } from './ProvenancePanel'
import { RunExportButtons } from './RunExportButtons'
import { buildSummary } from './build-summary'

// Stated on both charts (architecture.md §5.4); never leave the sign ambiguous.
export const SIGN_CONVENTION = 'Loss is positive; earnings impact is negative.'

export function OverviewResults({ results }: { results: RunResults }) {
  const modules = [
    { label: 'Supply', value: results.contributions.supply.cvar99 },
    { label: 'Energy', value: results.contributions.energy.cvar99 },
    { label: 'Market', value: results.contributions.market.cvar99 },
  ]

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="overview-summary-title"
        className="rounded-lg border-l-4 border-[var(--color-orange)] bg-[var(--color-surface-pure)] px-4 py-3 shadow-[var(--shadow-card)]"
      >
        <h2 id="overview-summary-title" className="sr-only">
          Summary
        </h2>
        <p
          data-testid="overview-summary"
          className="text-base leading-relaxed text-[var(--color-dark-slate)]"
        >
          {buildSummary(results)}
        </p>
      </section>

      <RunExportButtons runId={results._id} />

      <KpiGrid results={results} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div id="loss-distribution" className="scroll-mt-6">
          <HistogramChart
            title="Quarterly earnings shortfall distribution"
            edges={results.histogram.edges}
            counts={results.histogram.counts}
            var95={results.kpis.var95}
            var99={results.kpis.var99}
            xAxisTitle="Earnings shortfall (USD per quarter)"
            yAxisTitle="Simulated quarters (count)"
            signConvention={SIGN_CONVENTION}
            badge={
              <span className="rounded-full bg-[var(--color-dark-slate-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--color-dark-slate)]">
                {formatCount(results.iterations)} iterations
              </span>
            }
            formatValue={formatCurrencyCompact}
          />
        </div>

        <ContributionBar
          title="CVaR99 contribution by module"
          items={modules}
          xAxisTitle="CVaR99 contribution (USD per quarter)"
          yAxisTitle="Risk module"
          signConvention={SIGN_CONVENTION}
          formatValue={formatCurrency}
        />
      </div>

      <ProvenancePanel results={results} />
    </div>
  )
}
