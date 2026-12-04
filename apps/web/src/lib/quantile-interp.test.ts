import { describe, expect, it } from 'vitest'
import { interpolateLeadTimeQuantile } from './quantile-interp'

describe('interpolateLeadTimeQuantile', () => {
  const quantiles = { '50': 12.2, '90': 18.5, '95': 21, '99': 28.4 }

  it('linearly interpolates between stored levels', () => {
    expect(interpolateLeadTimeQuantile(quantiles, 0.925)).toBeCloseTo(19.75)
  })

  it('returns an exact quantile knot', () => {
    expect(interpolateLeadTimeQuantile(quantiles, 0.95)).toBe(21)
  })

  it('clamps a target below the first stored level', () => {
    expect(interpolateLeadTimeQuantile(quantiles, 0.25)).toBe(12.2)
  })

  it('clamps a target above the last stored level', () => {
    expect(interpolateLeadTimeQuantile(quantiles, 1)).toBe(28.4)
  })

  it('interpolates across a missing percentile level', () => {
    expect(
      interpolateLeadTimeQuantile({ '50': 10, '99': 20 }, 0.75),
    ).toBeCloseTo(10 + (25 / 49) * 10)
  })

  it('rejects NaN confidence input', () => {
    expect(() => interpolateLeadTimeQuantile(quantiles, Number.NaN)).toThrow(
      RangeError,
    )
  })
})
