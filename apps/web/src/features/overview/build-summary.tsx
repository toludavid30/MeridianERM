import type { ReactNode } from 'react'
import {
  formatCount,
  formatCurrency,
  formatCurrencyRange,
  formatPercent,
} from '../../lib/format'
import type { RunResults } from '../../types'

/**
 * The Overview's plain-language answer (FR-UI-02).
 *
 * Pure on purpose: every number comes from `results` and is rendered through
 * the same formatters as the KPI tiles, so the sentence and the tiles cannot
 * drift apart. It returns React nodes, never an HTML string, so no user- or
 * server-supplied value is ever interpreted as markup.
 *
 * The supply share is presentation arithmetic over the reported CVaR99
 * contributions (the same three numbers the contribution chart plots). It is
 * not new risk math: no sampling, estimation or extrapolation happens here.
 */
export function buildSummary(results: RunResults): ReactNode {
  const { kpis, contributions, iterations } = results

  const supply = contributions.supply.cvar99
  const attributedTail =
    supply + contributions.energy.cvar99 + contributions.market.cvar99
  const supplyShare = attributedTail > 0 ? supply / attributedTail : null
  const [var99Low, var99High] = kpis.ci95.var99

  return (
    <>
      There&apos;s a <strong>{formatPercent(kpis.pMiss)}</strong> chance this
      quarter&apos;s earnings miss the target. The 95% loss quantile (VaR95) is{' '}
      <strong>{formatCurrency(kpis.var95)}</strong>.{' '}
      {supplyShare === null ? (
        <>Module contributions are unavailable for this run. </>
      ) : (
        <>
          Supply delays account for{' '}
          <strong>{formatPercent(supplyShare)}</strong> of the{' '}
          <strong>{formatCurrency(attributedTail)}</strong> attributed CVaR99
          tail risk (<strong>{formatCurrency(supply)}</strong> from supply).{' '}
        </>
      )}
      VaR99 is <strong>{formatCurrency(kpis.var99)}</strong>, with a 95%
      confidence interval of{' '}
      <strong>{formatCurrencyRange(var99Low, var99High)}</strong>, across{' '}
      <strong>{formatCount(iterations)}</strong> simulated quarters.
    </>
  )
}
