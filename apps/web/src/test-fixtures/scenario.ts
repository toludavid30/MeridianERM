import type { ScenarioResponse } from '../types'

/**
 * A complete scenario version used by the Builder tests. Every numeric config
 * value is assumption-backed, matching ScenarioConfigSchema.
 */
export function scenarioResponse(
  overrides: Partial<ScenarioResponse> = {},
): ScenarioResponse {
  return {
    id: '42',
    name: 'Baseline 2026',
    description: 'Calibrated baseline for the current quarter.',
    version: 3,
    config: {
      horizonDays: { value: 63, assumptionId: '11' },
      confidence: [
        { value: 0.95, assumptionId: '12' },
        { value: 0.99, assumptionId: '13' },
      ],
      copula: {
        supply: { value: 0.3, assumptionId: '14' },
        energy: { value: 0.25, assumptionId: '15' },
      },
      energyStress: { value: 1, assumptionId: '15' },
      marketFactors: [
        { symbol: 'COPPER', volatility: { value: 1.2, assumptionId: '16' } },
        { symbol: 'EURUSD' },
      ],
      orders: [
        {
          id: 'o_1',
          revenue: { value: 480_000, assumptionId: '17' },
          deadlineDays: { value: 45, assumptionId: '18' },
          penaltyRate: { value: 0.02, assumptionId: '19' },
          lostSalesFrac: { value: 0.15, assumptionId: '20' },
        },
      ],
      parts: [
        {
          id: 'p_1',
          legs: [
            {
              supplierId: 's_1',
              leadTimeDays: { value: 10, assumptionId: '21' },
              probability: { value: 0.95, assumptionId: '22' },
              cost: { value: 100, assumptionId: '23' },
            },
          ],
        },
      ],
      mitigations: [{ type: 'dual_source', partId: 'p_1' }],
    },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-02T10:00:00.000Z',
    isTemplate: false,
    ...overrides,
  }
}
