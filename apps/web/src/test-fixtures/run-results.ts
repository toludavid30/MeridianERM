import type { RunResponse, RunResults } from '../types'

// Shared test data. Typed against the contract-derived types so a schema change
// breaks compilation here instead of silently drifting from the API.
export const FIXTURE_RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV'
export const OTHER_RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAW'

export function runResponse(overrides: Partial<RunResponse> = {}): RunResponse {
  return {
    id: FIXTURE_RUN_ID,
    status: 'completed',
    iterations: 10_000,
    seed: '42',
    scenarioVersionId: 'scenario-1',
    createdAt: '2026-10-30T10:00:00.000Z',
    updatedAt: '2026-10-30T10:00:05.000Z',
    isTemplate: true,
    ...overrides,
  }
}

export function runResults(overrides: Partial<RunResults> = {}): RunResults {
  return {
    _id: FIXTURE_RUN_ID,
    status: 'completed',
    seed: '42',
    iterations: 10_000,
    snapshotId: 'snapshot-2026-10',
    engineVersion: '0.9.3',
    engineContract: '1.0',
    kpis: {
      meanLoss: 320_000,
      var95: 1_150_000,
      var99: 1_560_000,
      cvar95: 1_320_000,
      cvar99: 1_840_000,
      pMiss: 0.05,
      ci95: { var99: [1_410_000, 1_700_000] },
    },
    contributions: {
      supply: { cvar99: 828_000 },
      energy: { cvar99: 644_000 },
      market: { cvar99: 368_000 },
    },
    histogram: {
      metric: 'earningsShortfall',
      edges: [
        0, 200_000, 400_000, 600_000, 800_000, 1_000_000, 1_200_000, 1_400_000,
        1_600_000, 1_800_000, 2_000_000,
      ],
      counts: [120, 340, 800, 1450, 2100, 2400, 1750, 720, 250, 70],
    },
    perOrder: [
      {
        orderId: 'o_1',
        pOnTime: 0.93,
        expectedDelayDays: 8,
        q: { '50': 5, '90': 9, '95': 12, '99': 18 },
      },
    ],
    leadTimeHistogram: {
      edges: [0, 5, 10, 15, 20],
      counts: [2, 8, 12, 4],
    },
    convergence: {
      batches: 100,
      var99BatchMean: 1_560_000,
      var99StdErr: 12_000,
      trace: [1_500_000, 1_550_000, 1_560_000],
    },
    timings: { computeMs: 4200, persistMs: 320 },
    createdAt: '2026-10-30T10:00:00.000Z',
    provenance: {
      snapshotId: 'snapshot-2026-10',
      engineVersion: '0.9.3',
      seed: '42',
      assumptionIds: ['as_lead_time', 'as_correlation'],
    },
    ...overrides,
  }
}
