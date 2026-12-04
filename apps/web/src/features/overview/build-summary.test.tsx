import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  formatCount,
  formatCurrency,
  formatCurrencyRange,
  formatPercent,
} from '../../lib/format'
import { runResults } from '../../test-fixtures/run-results'
import type { RunResults } from '../../types'
import { buildSummary } from './build-summary'

afterEach(() => cleanup())

function renderSummary(results: RunResults): string {
  render(<p data-testid="summary">{buildSummary(results)}</p>)
  return screen.getByTestId('summary').textContent ?? ''
}

describe('buildSummary', () => {
  it('returns React nodes instead of an HTML string', () => {
    const summary = buildSummary(runResults())
    expect(typeof summary).not.toBe('string')
    expect(summary).not.toBeNull()
  })

  it('formats every number from the results through lib/format', () => {
    const results = runResults()
    const text = renderSummary(results)

    expect(text).toContain(formatPercent(results.kpis.pMiss))
    expect(text).toContain(formatCurrency(results.kpis.var95))
    expect(text).toContain(formatCurrency(results.kpis.var99))
    expect(text).toContain(formatCurrencyRange(...results.kpis.ci95.var99))
    expect(text).toContain(formatCount(results.iterations))

    // The share is derived from the reported contributions: 828k of 1.84M.
    expect(text).toContain('45%')
    expect(text).toContain(formatCurrency(results.contributions.supply.cvar99))
    expect(text).toContain(
      formatCurrency(
        results.contributions.supply.cvar99 +
          results.contributions.energy.cvar99 +
          results.contributions.market.cvar99,
      ),
    )
  })

  it('derives the sentence from the supplied results, not from constants', () => {
    const base = runResults()
    const changed: RunResults = {
      ...base,
      kpis: { ...base.kpis, var95: 2_225_000, pMiss: 0.12 },
      contributions: {
        supply: { cvar99: 100_000 },
        energy: { cvar99: 700_000 },
        market: { cvar99: 200_000 },
      },
    }

    const text = renderSummary(changed)

    expect(text).toContain(formatCurrency(2_225_000))
    expect(text).not.toContain(formatCurrency(base.kpis.var95))
    expect(text).toContain(formatPercent(0.12))
    expect(text).toContain(formatPercent(0.1))
  })

  it('stays finite when no module contribution is reported', () => {
    const base = runResults()
    const text = renderSummary({
      ...base,
      contributions: {
        supply: { cvar99: 0 },
        energy: { cvar99: 0 },
        market: { cvar99: 0 },
      },
    })

    expect(text).toContain('unavailable')
    expect(text).not.toMatch(/NaN|Infinity/)
  })
})
