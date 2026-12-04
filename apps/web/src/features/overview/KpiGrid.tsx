import { Link } from 'react-router-dom'
import {
  formatCount,
  formatCurrency,
  formatCurrencyRange,
  formatPercent,
} from '../../lib/format'
import type { RunResults } from '../../types'

interface KpiTile {
  key: string
  label: string
  value: string
  interval?: string
  basis: string
  methodHref: string
}

function buildTiles(results: RunResults): KpiTile[] {
  const { kpis, iterations } = results
  const [var99Low, var99High] = kpis.ci95.var99
  const quarters = `${formatCount(iterations)} simulated quarters`

  // VaR95, CVaR95 and P(miss) have no confidence interval in the contract, so
  // each one names the distribution it is read from instead of standing alone.
  return [
    {
      key: 'var95',
      label: 'VaR 95%',
      value: formatCurrency(kpis.var95),
      basis: `95th percentile of the quarterly loss distribution over ${quarters}.`,
      methodHref: '/methods#var',
    },
    {
      key: 'var99',
      label: 'VaR 99%',
      value: formatCurrency(kpis.var99),
      interval: formatCurrencyRange(var99Low, var99High),
      basis: `99th percentile of the quarterly loss distribution over ${quarters}.`,
      methodHref: '/methods#var',
    },
    {
      key: 'cvar95',
      label: 'CVaR 95%',
      value: formatCurrency(kpis.cvar95),
      basis: `Mean loss of the worst 5% of the ${quarters}.`,
      methodHref: '/methods#cvar',
    },
    {
      key: 'p-miss',
      label: 'P(earnings miss)',
      value: formatPercent(kpis.pMiss),
      basis: `Share of the ${quarters} below the earnings-miss threshold.`,
      methodHref: '/methods#p-miss',
    },
  ]
}

/**
 * Hero KPIs (FR-UI-02). Every value links to its method, and no point estimate
 * is shown without either its 95% CI or the distribution it is read from.
 */
export function KpiGrid({ results }: { results: RunResults }) {
  const tiles = buildTiles(results)

  return (
    <section aria-labelledby="kpi-grid-title">
      <h2 id="kpi-grid-title" className="sr-only">
        Headline risk metrics
      </h2>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <li
            key={tile.key}
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
          >
            <h3 className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
              {tile.label}
            </h3>

            <p
              data-testid={`kpi-${tile.key}`}
              className="mt-2 font-mono text-2xl font-semibold text-[var(--color-dark-slate)]"
            >
              <Link
                to={tile.methodHref}
                aria-label={`${tile.label}: ${tile.value}. See the method.`}
                className="underline decoration-[var(--color-orange)] decoration-2 underline-offset-4 hover:text-[var(--color-orange)]"
              >
                {tile.value}
              </Link>
            </p>

            {tile.interval ? (
              <p
                data-testid={`kpi-${tile.key}-interval`}
                className="mt-1 font-mono text-xs text-[var(--color-dark-slate)]"
              >
                <span className="text-[var(--color-dark-slate-light)]">
                  95% CI{' '}
                </span>
                {tile.interval}
              </p>
            ) : null}

            <p className="mt-2 text-xs leading-relaxed text-[var(--color-dark-slate-light)]">
              {tile.basis}
            </p>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-xs text-[var(--color-dark-slate-light)]">
        Point estimates carry their 95% confidence interval where the engine
        reports one; otherwise they are read directly from the simulated
        distribution plotted below.
      </p>
    </section>
  )
}
