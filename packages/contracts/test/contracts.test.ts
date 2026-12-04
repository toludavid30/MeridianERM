import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ApiErrorSchema,
  AssumptionsResponseSchema,
  CalibrationCompletedEventSchema,
  CalibrationFailedEventSchema,
  CalibrationResponseSchema,
  DataQualityResponseSchema,
  DataSourcesResponseSchema,
  EnergyResultsSliceSchema,
  EngineMessageSchemas,
  EngineRunErrorCodeSchema,
  EngineScenarioConfigSchema,
  HttpErrorCodeSchema,
  MarketResultsSliceSchema,
  MitigationTypeSchema,
  ProgressEventSchema,
  RunCancelledEventSchema,
  RunCompletedEventSchema,
  RunFailedEventSchema,
  RunStartedEventSchema,
  RunSummarySchema,
  ScenarioConfigSchema,
  ScenarioPresetParamsSchema,
  SimulateJobSchema,
  StateEventSchema,
  UserRoleSchema,
} from '../src/index.js';

const fixtures = resolve(import.meta.dirname, '../fixtures');
const validSchemas = {
  'simulate-job.json': SimulateJobSchema,
  'run-started.json': RunStartedEventSchema,
  'run-progress.json': ProgressEventSchema,
  'run-completed.json': RunCompletedEventSchema,
  'run-failed.json': RunFailedEventSchema,
  'run-cancelled.json': RunCancelledEventSchema,
  'calibration-completed.json': CalibrationCompletedEventSchema,
  'calibration-failed.json': CalibrationFailedEventSchema,
  'run-summary.json': RunSummarySchema,
} as const;

describe('shared contracts', () => {
  it.each(Object.entries(validSchemas))('parses valid fixture %s', async (file, schema) => {
    const sample: unknown = JSON.parse(await readFile(resolve(fixtures, 'valid', file), 'utf8'));
    expect(schema.safeParse(sample).success).toBe(true);
  });

  it('rejects invalid fixture cases at their expected paths', async () => {
    const cases = JSON.parse(await readFile(resolve(fixtures, 'invalid/cases.json'), 'utf8')) as Array<{
      base: keyof typeof validSchemas;
      path: Array<string | number>;
      operation: 'set' | 'add' | 'oversize';
      value: unknown;
    }>;
    for (const testCase of cases) {
      const sample = JSON.parse(await readFile(resolve(fixtures, 'valid', testCase.base), 'utf8')) as Record<
        string,
        unknown
      >;
      if (testCase.operation === 'add') {
        sample['unexpected'] = testCase.value;
      } else if (testCase.operation === 'set') {
        let parent = sample;
        for (const part of testCase.path.slice(0, -1))
          parent = parent[part as string] as Record<string, unknown>;
        parent[testCase.path.at(-1) as string] = testCase.value;
      } else {
        let parent = sample;
        for (const part of testCase.path.slice(0, -1))
          parent = parent[part as string] as Record<string, unknown>;
        const values = parent[testCase.path.at(-1) as string] as unknown[];
        values.push(...Array.from({ length: 1001 }, () => testCase.value));
      }
      const schema = validSchemas[testCase.base];
      const result = schema.safeParse(sample);
      expect(result.success, testCase.base).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((issue) => issue.path.join('.') === testCase.path.join('.')),
          JSON.stringify({ testCase, issues: result.error.issues }),
        ).toBe(true);
      }
    }
  });

  it('uses closed enum sets and discriminates all state events', async () => {
    expect(UserRoleSchema.safeParse('owner').success).toBe(false);
    expect(HttpErrorCodeSchema.safeParse('UNKNOWN').success).toBe(false);
    expect(EngineRunErrorCodeSchema.safeParse('UNKNOWN').success).toBe(false);
    expect(
      ApiErrorSchema.safeParse({
        error: { code: 'PUBLISH_FAILED', message: 'Queue publish failed.' },
      }).success,
    ).toBe(true);
    expect(
      ApiErrorSchema.safeParse({
        error: { code: 'UNKNOWN', message: 'Unknown error.' },
      }).success,
    ).toBe(false);
    for (const file of [
      'run-started.json',
      'run-completed.json',
      'run-failed.json',
      'run-cancelled.json',
      'calibration-completed.json',
      'calibration-failed.json',
    ]) {
      const sample = JSON.parse(await readFile(resolve(fixtures, 'valid', file), 'utf8')) as unknown;
      expect(StateEventSchema.safeParse(sample).success).toBe(true);
    }
  });

  it('validates additive supply metrics and lead-time histogram bins', async () => {
    const sample = JSON.parse(
      await readFile(resolve(fixtures, 'valid/run-summary.json'), 'utf8'),
    ) as {
      leadTimeHistogram: { edges: number[]; counts: number[] };
      perOrder: Array<{ expectedDelayDays?: number }>;
    };

    expect(RunSummarySchema.safeParse(sample).success).toBe(true);

    sample.leadTimeHistogram.counts.push(1);
    expect(RunSummarySchema.safeParse(sample).success).toBe(false);
    sample.leadTimeHistogram.counts.pop();

    const firstOrder = sample.perOrder[0];
    if (!firstOrder) throw new Error('Expected the run summary fixture to include an order.');
    firstOrder.expectedDelayDays = -1;
    expect(RunSummarySchema.safeParse(sample).success).toBe(false);
  });

  it('accepts optional Methods metadata while preserving legacy API payloads', () => {
    expect(
      DataSourcesResponseSchema.safeParse({
        items: [
          {
            id: 'source-1',
            name: 'Shipments',
            status: 'available',
            retrievedAt: null,
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      DataSourcesResponseSchema.safeParse({
        items: [
          {
            id: 'source-1',
            name: 'Shipments',
            status: 'available',
            retrievedAt: '2026-10-30T10:00:00Z',
            url: 'javascript:alert(1)',
            license: {
              text: 'Open terms',
              url: 'https://example.test/license',
              retrieved: '2026-10-29T10:00:00Z',
            },
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      DataQualityResponseSchema.safeParse({
        batchId: 'batch-1',
        stages: [],
        before: { leadTime: { mean: 8, std: 3, p99: 19 } },
        after: { leadTime: { mean: 7, std: 2, p99: 16 } },
      }).success,
    ).toBe(true);
    expect(
      CalibrationResponseSchema.safeParse({
        snapshotId: 'snapshot-1',
        calibrated: true,
        groups: 1,
        fallbackCount: 0,
        version: '1.0',
        fitGroups: [
          {
            group: { mode: 'Ground', region: 'Western Europe' },
            n: 200,
            best: { dist: 'lognormal', aic: 100, ks: 0.02 },
            histogram: { edges: [0, 5, 10], density: [0.1, 0.2] },
            fittedPdf: [0.11, 0.19],
            qqPlot: { theoretical: [1, 2], empirical: [1.1, 1.9] },
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      AssumptionsResponseSchema.safeParse({
        items: [
          {
            id: 'assumption-1',
            key: 'disruptionProbability',
            value: 0.1,
            unit: 'probability',
            source: 'Expert estimate',
            rationale: 'Calibrated by risk committee',
            updatedAt: '2026-10-30T10:00:00Z',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('validates binned energy and market result slices', () => {
    expect(
      EnergyResultsSliceSchema.safeParse({
        quarterlyCostMultiplier: {
          edges: [0.5, 1, 1.5],
          counts: [12, 8],
        },
        netLoadPercentiles: [
          {
            balancingAuthority: 'BA-West',
            values: [
              { percentile: 50, netLoadMwh: 420 },
              { percentile: 95, netLoadMwh: 680 },
            ],
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      MarketResultsSliceSchema.safeParse({
        factorFans: [
          {
            symbol: 'COPPER',
            unit: 'USD/tonne',
            xValues: [0, 63],
            bands: [
              { percentile: 10, values: [8000, 7900] },
              { percentile: 50, values: [8100, 8200] },
              { percentile: 90, values: [8300, 8500] },
            ],
          },
        ],
        correlation: { factors: ['COPPER'], matrix: [[1]] },
      }).success,
    ).toBe(true);

    expect(
      EnergyResultsSliceSchema.safeParse({
        quarterlyCostMultiplier: {
          edges: [0.5, 1, 1.5],
          counts: [12],
        },
        netLoadPercentiles: [],
      }).success,
    ).toBe(false);
    expect(
      MarketResultsSliceSchema.safeParse({
        factorFans: [
          {
            symbol: 'COPPER',
            unit: 'USD/tonne',
            xValues: [0, 63],
            bands: [
              { percentile: 10, values: [8000, 7900] },
              { percentile: 50, values: [8100, 8200] },
              { percentile: 90, values: [8300, 8500] },
            ],
          },
          {
            symbol: 'FX',
            unit: 'EUR/USD',
            xValues: [0, 63],
            bands: [
              { percentile: 10, values: [1, 0.9] },
              { percentile: 50, values: [1, 1.1] },
              { percentile: 90, values: [1, 1.2] },
            ],
          },
        ],
        correlation: {
          factors: ['COPPER', 'FX'],
          matrix: [
            [1, 0.5],
            [0.2, 1],
          ],
        },
      }).success,
    ).toBe(false);
  });

  it('matches committed JSON Schemas when regenerated from Zod', async () => {
    for (const [name, schema] of Object.entries(EngineMessageSchemas)) {
      const expected = z.toJSONSchema(schema, { target: 'draft-2020-12', unrepresentable: 'any' });
      const actual = JSON.parse(
        await readFile(resolve(fixtures, `../schemas/${name}.schema.json`), 'utf8'),
      ) as unknown;
      expect(actual).toEqual(expected);
    }
  });
});

const assumed = (value: number) => ({ value, assumptionId: 'assumption_1' });

function scenarioConfig(energyStress?: number) {
  return {
    horizonDays: assumed(63),
    confidence: [assumed(0.95)],
    copula: { supply: assumed(0.3), energy: assumed(0.3) },
    ...(energyStress === undefined ? {} : { energyStress: assumed(energyStress) }),
    marketFactors: [],
    orders: [],
    parts: [],
    mitigations: [],
  };
}

function engineConfig(energyStress?: number) {
  return {
    horizonDays: 63,
    confidence: [0.95],
    copula: { supply: 0.3, energy: 0.3 },
    ...(energyStress === undefined ? {} : { energyStress }),
    marketFactors: [],
    orders: [],
    parts: [],
    mitigations: [],
  };
}

describe('energy stress and mitigation contracts', () => {
  it.each([0, 1, 10])('accepts energyStress = %s on both configs', (value) => {
    expect(ScenarioConfigSchema.safeParse(scenarioConfig(value)).success).toBe(true);
    expect(EngineScenarioConfigSchema.safeParse(engineConfig(value)).success).toBe(true);
  });

  it.each([-0.1, 10.1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects energyStress = %s on both configs',
    (value) => {
      expect(ScenarioConfigSchema.safeParse(scenarioConfig(value)).success).toBe(false);
      expect(EngineScenarioConfigSchema.safeParse(engineConfig(value)).success).toBe(false);
    },
  );

  it('treats an absent energyStress as no override', () => {
    expect(ScenarioConfigSchema.safeParse(scenarioConfig()).success).toBe(true);
    expect(EngineScenarioConfigSchema.safeParse(engineConfig()).success).toBe(true);
  });

  it('keeps the mitigation type enum closed to the four canonical values', () => {
    for (const value of ['dual_source', 'add_buffer', 'expedite', 'hedge_fx']) {
      expect(MitigationTypeSchema.safeParse(value).success, value).toBe(true);
    }
    expect(MitigationTypeSchema.safeParse('buffer_days').success).toBe(false);
    expect(MitigationTypeSchema.safeParse('DUAL_SOURCE').success).toBe(false);
  });

  it('accepts the canonical mitigations inside a scenario config', () => {
    const config = {
      ...scenarioConfig(),
      mitigations: [
        { type: 'dual_source', partId: 'p_1' },
        { type: 'add_buffer', partId: 'p_1', value: assumed(7) },
        { type: 'expedite', partId: 'p_1', supplierId: 's_1', value: assumed(1.2) },
        { type: 'hedge_fx', value: assumed(0.5) },
      ],
    };
    expect(ScenarioConfigSchema.safeParse(config).success).toBe(true);
  });

  it('keeps both P0 preset names accepted', () => {
    for (const preset of ['Baseline', 'Port strike']) {
      expect(ScenarioPresetParamsSchema.safeParse({ preset }).success, preset).toBe(true);
    }
  });
});
