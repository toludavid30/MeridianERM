import { z } from 'zod';

const id = z.string().min(1).max(64);
const shortText = z.string().min(1).max(256);
const timestamp = z.iso.datetime().max(40);
// rules.md §4.3: scenario names are 1..80 chars after trim and contain no
// control characters; free-text descriptions are capped at 500 chars.
const scenarioName = z
  .string()
  .trim()
  .min(1, 'Enter a scenario name')
  .max(80, 'Use 80 characters or fewer')
  .regex(/^[^\u0000-\u001F\u007F]*$/, 'Scenario name contains control characters');
const scenarioDescription = z
  .string()
  .trim()
  .max(500, 'Use 500 characters or fewer');
const finite = z.number().min(-1e15).max(1e15);
const boundedInt = (min: number, max: number, message?: string) => {
  const base = z.number().int();
  return message ? base.min(min, message).max(max, message) : base.min(min).max(max);
};
const queryInt = (min: number, max: number) =>
  z.string().max(String(max).length).regex(/^\d+$/).transform(Number).pipe(boundedInt(min, max));

export const UserRoleSchema = z.enum(['admin', 'analyst', 'viewer', 'demo']);
export type UserRole = z.infer<typeof UserRoleSchema>;
// rules.md §4.3: mitigation toggles use a closed enum. P1 types stay in the
// enum so existing versions still parse; the Builder hides their controls.
export const MitigationTypeSchema = z.enum(['dual_source', 'add_buffer', 'expedite', 'hedge_fx']);
export type MitigationType = z.infer<typeof MitigationTypeSchema>;
export const HttpErrorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'RATE_LIMITED',
  'QUOTA_EXCEEDED',
  'QUEUE_FULL',
  'ENGINE_OFFLINE',
  'BUSY',
  'SNAPSHOT_NOT_READY',
  'INTERNAL',
]);
export const EngineRunErrorCodeSchema = z.enum([
  'INVALID_CONFIG',
  'CONTRACT_MISMATCH',
  'NUMERIC_FAILURE',
  'RUN_TIMEOUT',
  'PERSIST_FAILED',
  'DELIVERY_LIMIT_EXCEEDED',
  'HEARTBEAT_TIMEOUT',
  'QUEUE_TIMEOUT',
  'PUBLISH_FAILED',
  'SNAPSHOT_NOT_READY',
  'INTERNAL',
]);
export const RunStatusSchema = z.enum([
  'queued',
  'running',
  'cancelling',
  'completed',
  'failed',
  'cancelled',
]);
export const ApiErrorSchema = z
  .object({
    error: z
      .object({
        code: z.union([HttpErrorCodeSchema, EngineRunErrorCodeSchema]),
        message: z.string().min(1).max(512),
        requestId: z.string().max(64).optional(),
        details: z
          .array(z.object({ path: z.string().max(256), message: z.string().max(256) }).strict())
          .max(32)
          .optional(),
      })
      .strict(),
  })
  .strict();

// REST schemas are grouped by endpoint; all request objects reject unknown properties.
export const RegisterRequestSchema = z
  .object({ email: z.email().max(254), password: z.string().min(12).max(128) })
  .strict();
export const LoginRequestSchema = RegisterRequestSchema;
export const JudgeDemoRequestSchema = z.object({}).strict();
export const UserResponseSchema = z.object({ id, email: z.email().max(254), role: UserRoleSchema }).strict();
export const AuthResponseSchema = z
  .object({ token: z.string().min(1).max(4096), user: UserResponseSchema })
  .strict();
// Contract addition for FR-AUTH-02/architecture §10.5: the judge demo must land
// on the shared template baseline run, so the response carries its run ID.
// Optional until the gateway starts returning it; the SPA falls back to the
// Overview's "latest template baseline" behaviour when it is absent.
export const JudgeDemoResponseSchema = AuthResponseSchema.extend({
  templateBaselineRunId: id.optional(),
}).strict();
export const MeResponseSchema = UserResponseSchema;
export const WsTicketRequestSchema = z.object({}).strict();
export const WsTicketResponseSchema = z
  .object({ ticket: z.string().min(1).max(256), expiresIn: boundedInt(1, 30) })
  .strict();

export const PaginationQuerySchema = z
  .object({ limit: queryInt(1, 100).default(25), cursor: z.string().max(128).optional() })
  .strict();
const entityId = z
  .string()
  .min(1)
  .max(19)
  .regex(/^[1-9][0-9]*$/)
  .refine((value) => BigInt(value) <= 9223372036854775807n);
export const EntityKindSchema = z.enum([
  'suppliers',
  'parts',
  'bom_items',
  'supplier_parts',
  'routes',
  'orders',
  'facilities',
  'market_exposures',
]);
export const EntityCollectionParamsSchema = z.object({ kind: EntityKindSchema }).strict();
const entityKey = z.union([
  entityId,
  z
    .string()
    .min(3)
    .max(39)
    .regex(/^[1-9][0-9]{0,18}:[1-9][0-9]{0,18}$/)
    .refine((value) => value.split(':').every((part) => BigInt(part) <= 9223372036854775807n)),
]);
export const EntityParamsSchema = z.object({ kind: EntityKindSchema, id: entityKey }).strict();
const legsSchema = z
  .array(
    z
      .object({
        mode: z.string().min(1).max(64),
        region: z.string().min(1).max(128),
        days: boundedInt(0, 3650),
      })
      .strict(),
  )
  .max(16);
const entityFields = {
  suppliers: z
    .object({
      name: shortText,
      country: z.string().min(2).max(2),
      region: z.string().min(1).max(128),
      baseReliability: z.number().min(0).max(1),
      notes: z.string().max(2048).nullable().optional(),
    })
    .strict(),
  parts: z
    .object({
      name: shortText,
      criticality: z.string().min(1).max(32),
      unitCost: z.number().min(0).max(1e12),
    })
    .strict(),
  bom_items: z
    .object({ parentPartId: entityId, childPartId: entityId, quantity: z.number().gt(0).max(1e8) })
    .strict(),
  supplier_parts: z
    .object({
      supplierId: entityId,
      partId: entityId,
      share: z.number().min(0).max(1),
      productionDaysMin: boundedInt(0, 3650),
      productionDaysMode: boundedInt(0, 3650),
      productionDaysMax: boundedInt(0, 3650),
    })
    .strict(),
  routes: z
    .object({
      supplierId: entityId,
      facilityId: entityId,
      mode: z.string().min(1).max(64),
      legs: legsSchema,
      calibrationGroup: z.string().min(1).max(128),
    })
    .strict(),
  orders: z
    .object({
      productPartId: entityId,
      quantity: z.number().gt(0).max(1e12),
      revenue: z.number().min(0).max(1e12),
      orderDate: z.iso.date().max(10),
      deadlineDate: z.iso.date().max(10),
      penaltyRate: z.number().min(0).max(1e6),
      lostSalesFrac: z.number().min(0).max(1),
    })
    .strict(),
  facilities: z
    .object({
      companyId: entityId,
      name: shortText,
      balancingAuthority: z.string().min(1).max(64),
      baselineLoadMwh: z.number().min(0).max(1e12),
      baselineEnergyCost: z.number().min(0).max(1e12),
    })
    .strict(),
  market_exposures: z
    .object({
      companyId: entityId,
      factorSymbol: z.string().min(1).max(32),
      exposureType: z.enum(['cost', 'fx', 'treasury']),
      amount: z.number().min(-1e12).max(1e12),
      hedgeRatio: z.number().min(0).max(1),
    })
    .strict(),
} as const;
// rules.md §4.3: severity ranges are ordered. The refine lives on the full
// create/response shapes because a partial update has no way to check the
// merged row; the gateway must re-validate after merging.
const productionDaysInOrder = <
  S extends z.ZodType<{
    productionDaysMin: number;
    productionDaysMode: number;
    productionDaysMax: number;
  }>,
>(
  schema: S,
) =>
  schema.refine(
    (value) =>
      value.productionDaysMin <= value.productionDaysMode &&
      value.productionDaysMode <= value.productionDaysMax,
    {
      message: 'productionDaysMin must be <= productionDaysMode <= productionDaysMax',
      path: ['productionDaysMode'],
    },
  );
export const EntityCreateSchemas = Object.freeze({
  ...entityFields,
  supplier_parts: productionDaysInOrder(entityFields.supplier_parts),
});
export const EntityUpdateSchemas = Object.freeze({
  suppliers: entityFields.suppliers.partial().strict(),
  parts: entityFields.parts.partial().strict(),
  bom_items: entityFields.bom_items.omit({ parentPartId: true, childPartId: true }).partial().strict(),
  supplier_parts: entityFields.supplier_parts.omit({ supplierId: true, partId: true }).partial().strict(),
  routes: entityFields.routes.partial().strict(),
  orders: entityFields.orders.partial().strict(),
  facilities: entityFields.facilities.partial().strict(),
  market_exposures: entityFields.market_exposures.partial().strict(),
});
export const EntityCreateSchema = z.union(Object.values(EntityCreateSchemas));
export const EntityUpdateSchema = z.union(Object.values(EntityUpdateSchemas));
const entityResponseFields = {
  suppliers: entityFields.suppliers.extend({ id: z.string().max(40) }).strict(),
  parts: entityFields.parts.extend({ id: z.string().max(40) }).strict(),
  bom_items: entityFields.bom_items.extend({ id: z.string().max(40) }).strict(),
  supplier_parts: entityFields.supplier_parts.extend({ id: z.string().max(40) }).strict(),
  routes: entityFields.routes.extend({ id: z.string().max(40) }).strict(),
  orders: entityFields.orders.extend({ id: z.string().max(40) }).strict(),
  facilities: entityFields.facilities.extend({ id: z.string().max(40) }).strict(),
  market_exposures: entityFields.market_exposures.extend({ id: z.string().max(40) }).strict(),
};
export const EntityResponseSchemas = Object.freeze({
  ...entityResponseFields,
  supplier_parts: productionDaysInOrder(entityResponseFields.supplier_parts),
});
export const EntityResponseSchema = z.union(Object.values(EntityResponseSchemas));
export const EntityListResponseSchema = z
  .object({ items: z.array(EntityResponseSchema).max(100), nextCursor: z.string().max(128).nullable() })
  .strict();
export const EntityEndpointSchemas = Object.freeze(
  Object.fromEntries(
    EntityKindSchema.options.map(
      (kind) =>
        [
          kind,
          {
            list: {
              params: z.object({ kind: z.literal(kind) }).strict(),
              query: PaginationQuerySchema,
              response: EntityListResponseSchema,
            },
            read: { params: EntityParamsSchema, response: EntityResponseSchema },
            create: {
              params: z.object({ kind: z.literal(kind) }).strict(),
              body: EntityCreateSchemas[kind],
              response: EntityResponseSchema,
            },
            update: {
              params: EntityParamsSchema,
              body: EntityUpdateSchemas[kind],
              response: EntityResponseSchemas[kind],
            },
            delete: { params: EntityParamsSchema, response: z.object({ deleted: z.literal(true) }).strict() },
          },
        ] as const,
    ),
  ),
);

export const EngineScenarioConfigSchema = z
  .object({
    horizonDays: boundedInt(1, 365),
    confidence: z.array(z.number().min(0.5).max(0.9999)).min(1).max(10),
    copula: z.object({ supply: z.number().min(0).max(0.8), energy: z.number().min(0).max(0.8) }).strict(),
    // Contract addition for FR-SCN-02: dimensionless multiplier on the sampled
    // energy cost. 1 = calibrated baseline, 0 = no energy cost, 10 = 10x.
    // Absent means no override (the engine uses 1), not zero. Optional so jobs
    // produced before the field existed still parse.
    energyStress: z.number().min(0).max(10).optional(),
    marketFactors: z
      .array(
        z
          .object({ symbol: z.string().min(1).max(32), volatility: z.number().min(0).max(10).optional() })
          .strict(),
      )
      .max(8),
    orders: z
      .array(
        z
          .object({
            id,
            revenue: z.number().min(0).max(1e12),
            deadlineDays: boundedInt(0, 3650),
            penaltyRate: z.number().min(0).max(1),
            lostSalesFrac: z.number().min(0).max(1),
          })
          .strict(),
      )
      .max(500),
    parts: z
      .array(
        z
          .object({
            id,
            legs: z
              .array(
                z
                  .object({
                    supplierId: id,
                    leadTimeDays: boundedInt(0, 3650),
                    probability: z.number().min(0).max(1),
                    cost: z.number().min(0).max(1e12),
                  })
                  .strict(),
              )
              .max(16),
          })
          .strict(),
      )
      .max(2000),
    mitigations: z
      .array(
        z
          .object({
            type: MitigationTypeSchema,
            partId: id.optional(),
            supplierId: id.optional(),
            value: z.number().min(0).max(1e12).optional(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
const assumedNumber = (min: number, max: number) =>
  z
    .object({
      value: z
        .number()
        .min(min, `Must be at least ${min}`)
        .max(max, `Must be at most ${max}`),
      assumptionId: z.string().min(1).max(128),
    })
    .strict();
const assumedInt = (min: number, max: number) =>
  z
    .object({
      value: boundedInt(min, max, `Must be a whole number from ${min} to ${max}`),
      assumptionId: z.string().min(1).max(128),
    })
    .strict();
export const ScenarioConfigSchema = z
  .object({
    horizonDays: assumedInt(1, 365),
    confidence: z.array(assumedNumber(0.5, 0.9999)).min(1).max(10),
    copula: z.object({ supply: assumedNumber(0, 0.8), energy: assumedNumber(0, 0.8) }).strict(),
    // Contract addition for FR-SCN-02; see EngineScenarioConfigSchema above.
    // Dimensionless multiplier on the sampled energy cost: 1 = calibrated
    // baseline, 0 = no energy cost, 10 = 10x; absent = no override (1).
    energyStress: assumedNumber(0, 10).optional(),
    marketFactors: z
      .array(
        z.object({ symbol: z.string().min(1).max(32), volatility: assumedNumber(0, 10).optional() }).strict(),
      )
      .max(8),
    orders: z
      .array(
        z
          .object({
            id,
            revenue: assumedNumber(0, 1e12),
            deadlineDays: assumedInt(0, 3650),
            penaltyRate: assumedNumber(0, 1),
            lostSalesFrac: assumedNumber(0, 1),
          })
          .strict(),
      )
      .max(500),
    parts: z
      .array(
        z
          .object({
            id,
            legs: z
              .array(
                z
                  .object({
                    supplierId: id,
                    leadTimeDays: assumedInt(0, 3650),
                    probability: assumedNumber(0, 1),
                    cost: assumedNumber(0, 1e12),
                  })
                  .strict(),
              )
              .max(16),
          })
          .strict(),
      )
      .max(2000),
    mitigations: z
      .array(
        z
          .object({
            type: MitigationTypeSchema,
            partId: id.optional(),
            supplierId: id.optional(),
            value: assumedNumber(0, 1e12).optional(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
export const ScenarioCreateRequestSchema = z
  .object({
    name: scenarioName,
    description: scenarioDescription.optional(),
    config: ScenarioConfigSchema,
  })
  .strict();
export const ScenarioUpdateRequestSchema = ScenarioCreateRequestSchema;
export const ScenarioCloneRequestSchema = z.object({ name: scenarioName }).strict();
export const ScenarioParamsSchema = z.object({ id: entityId }).strict();
export const ScenarioPresetParamsSchema = z.object({ preset: z.enum(['Baseline', 'Port strike']) }).strict();
export const ScenarioPresetRequestSchema = z.object({}).strict();
export const AssumptionParamsSchema = z.object({ id: z.string().min(1).max(256) }).strict();
export const ScenarioResponseSchema = z
  .object({
    id,
    name: shortText,
    description: z.string().max(2048),
    version: boundedInt(1, 1_000_000),
    config: ScenarioConfigSchema,
    createdAt: timestamp,
    updatedAt: timestamp,
    // Contract addition: template scenarios are shared and read-only (IDOR-10),
    // so the Builder needs the flag to hide edit controls. Optional so responses
    // without it still parse; the server remains the authority.
    isTemplate: z.boolean().optional(),
  })
  .strict();
export const ScenarioListResponseSchema = z
  .object({ items: z.array(ScenarioResponseSchema).max(100), nextCursor: z.string().max(128).nullable() })
  .strict();

const maxU64Seed = '18446744073709551615';
const u64RangePatterns = Array.from(maxU64Seed, (digit, index) => {
  const value = Number(digit);
  const min = index === 0 ? 1 : 0;
  return value > min
    ? `${maxU64Seed.slice(0, index)}[${String(min)}-${String(value - 1)}][0-9]{${String(maxU64Seed.length - index - 1)}}`
    : undefined;
}).filter((pattern) => pattern !== undefined);
const u64Seed = z
  .string()
  .max(20)
  .regex(new RegExp(`^(0|[1-9][0-9]{0,18}|${[...u64RangePatterns, maxU64Seed].join('|')})$`));
const eventEnvelope = { runId: id, seq: boundedInt(0, Number.MAX_SAFE_INTEGER), ts: timestamp };
export const SimulateJobSchema = z
  .object({
    runId: id,
    engineContract: z.literal('1.0'),
    seed: u64Seed,
    iterations: boundedInt(1000, 100000),
    snapshotId: id,
    config: EngineScenarioConfigSchema,
  })
  .strict();
export type SimulateJob = z.infer<typeof SimulateJobSchema>;

export const RunStartedEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('run.started'),
    engineVersion: z.string().min(1).max(64),
    iterations: boundedInt(1000, 100000),
    threads: boundedInt(1, 256),
  })
  .strict();
export const ProgressEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('run.progress'),
    pct: z.number().min(0).max(100),
    iterationsDone: boundedInt(0, 100000),
    itersPerSec: z.number().min(0).max(1e12),
    partial: z.object({ meanLoss: finite, var95: finite }).strict(),
  })
  .strict();
export const RunCompletedEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('run.completed'),
    mongoRunId: id,
    timings: z
      .object({ computeMs: z.number().min(0).max(86_400_000), persistMs: z.number().min(0).max(86_400_000) })
      .strict(),
  })
  .strict();
export const RunFailedEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('run.failed'),
    errorCode: EngineRunErrorCodeSchema,
    errorDetail: z.string().max(2048).optional(),
  })
  .strict();
export const RunCancelledEventSchema = z
  .object({ ...eventEnvelope, type: z.literal('run.cancelled'), iterationsDone: boundedInt(0, 100000) })
  .strict();
export const CalibrationCompletedEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('calibration.completed'),
    snapshotId: id,
    groups: boundedInt(0, 10000),
    fallbacks: boundedInt(0, 10000),
  })
  .strict();
export const CalibrationFailedEventSchema = z
  .object({
    ...eventEnvelope,
    type: z.literal('calibration.failed'),
    snapshotId: id,
    errorCode: EngineRunErrorCodeSchema,
    group: z.string().max(128).optional(),
  })
  .strict();
export const StateEventSchema = z.discriminatedUnion('type', [
  RunStartedEventSchema,
  RunCompletedEventSchema,
  RunFailedEventSchema,
  RunCancelledEventSchema,
  CalibrationCompletedEventSchema,
  CalibrationFailedEventSchema,
]);
export const EngineEventSchema = z.union([ProgressEventSchema, StateEventSchema]);
export type StateEvent = z.infer<typeof StateEventSchema>;
export type ProgressEvent = z.infer<typeof ProgressEventSchema>;
export type EngineEvent = z.infer<typeof EngineEventSchema>;

export const RunSummarySchema = z
  .object({
    _id: id,
    status: z.literal('completed'),
    seed: u64Seed,
    iterations: boundedInt(1000, 100000),
    snapshotId: id,
    engineVersion: z.string().min(1).max(64),
    engineContract: z.literal('1.0'),
    kpis: z
      .object({
        meanLoss: finite,
        var95: finite,
        var99: finite,
        cvar95: finite,
        cvar99: finite,
        pMiss: z.number().min(0).max(1),
        ci95: z.object({ var99: z.tuple([finite, finite]) }).strict(),
      })
      .strict(),
    contributions: z
      .object({
        supply: z.object({ cvar99: finite }).strict(),
        energy: z.object({ cvar99: finite }).strict(),
        market: z.object({ cvar99: finite }).strict(),
      })
      .strict(),
    histogram: z
      .object({
        metric: z.string().min(1).max(64),
        edges: z.array(finite).max(1001),
        counts: z.array(boundedInt(0, 100000)).max(1000),
      })
      .strict(),
    perOrder: z
      .array(
        z
          .object({
            orderId: id,
            pOnTime: z.number().min(0).max(1),
            expectedDelayDays: z.number().min(0).max(3650).optional(),
            q: z.object({ '50': finite, '90': finite, '95': finite, '99': finite }).strict(),
          })
          .strict(),
      )
      .max(500),
    leadTimeHistogram: z
      .object({
        edges: z.array(z.number().min(0).max(3650)).min(2).max(1001),
        counts: z.array(boundedInt(0, 100000)).min(1).max(1000),
      })
      .strict()
      .refine(
        (histogram) =>
          histogram.edges.length === histogram.counts.length + 1 &&
          histogram.edges.every(
            (edge, index) =>
              index === 0 ||
              (histogram.edges[index - 1] ?? Number.POSITIVE_INFINITY) < edge,
          ),
      )
      .optional(),
    convergence: z
      .object({
        batches: boundedInt(1, 10000),
        var99BatchMean: finite,
        var99StdErr: z.number().min(0).max(1e15),
        trace: z.array(finite).max(10000),
      })
      .strict(),
    timings: z
      .object({ computeMs: z.number().min(0).max(86_400_000), persistMs: z.number().min(0).max(86_400_000) })
      .strict(),
    createdAt: timestamp,
  })
  .strict();
export type RunSummary = z.infer<typeof RunSummarySchema>;

export const StartRunRequestSchema = z
  .object({ scenarioVersionId: id, iterations: boundedInt(1000, 100000), seed: u64Seed.optional() })
  .strict();
// The Builder's run-settings group (FR-SCN-02) validates the same iteration and
// seed fields the launcher will send, without inventing a second set of bounds.
export const RunSettingsSchema = StartRunRequestSchema.omit({ scenarioVersionId: true }).strict();
export type RunSettings = z.infer<typeof RunSettingsSchema>;
export const RunListQuerySchema = PaginationQuerySchema.extend({
  status: RunStatusSchema.optional(),
}).strict();
// Run IDs are the `r_` prefix plus a 26-character Crockford ULID everywhere:
// primary keys, result documents and event payloads (architecture.md §7.1).
const runId = z.string().regex(/^r_[0-9A-HJKMNP-TV-Z]{26}$/);
export const RunParamsSchema = z.object({ id: runId }).strict();
export const RunResponseSchema = z
  .object({
    id,
    status: RunStatusSchema,
    iterations: boundedInt(1000, 100000),
    seed: u64Seed,
    scenarioVersionId: id,
    errorCode: EngineRunErrorCodeSchema.nullable().optional(),
    createdAt: timestamp,
    updatedAt: timestamp,
    // Contract addition for the Overview without a :runId: template runs are
    // shared read-only baselines (architecture.md §10.5) and only this flag lets
    // the SPA pick the latest template instead of the caller's newest run.
    // Optional so responses without it still parse; the Overview then falls back
    // to the newest completed run it can see.
    isTemplate: z.boolean().optional(),
  })
  .strict();
export const RunListResponseSchema = z
  .object({ items: z.array(RunResponseSchema).max(100), nextCursor: z.string().max(128).nullable() })
  .strict();
export const CancelRunRequestSchema = z.object({}).strict();
export const CancelRunResponseSchema = z.object({ runId: id, status: z.literal('cancelling') }).strict();
const BinnedResultDistributionSchema = z
  .object({
    edges: z.array(z.number().min(0).max(1e15)).min(2).max(1001),
    counts: z.array(boundedInt(0, 100000)).min(1).max(1000),
  })
  .strict()
  .refine(
    (distribution) =>
      distribution.edges.length === distribution.counts.length + 1 &&
      distribution.edges.every(
        (edge, index) =>
          index === 0 ||
          (distribution.edges[index - 1] ?? Number.POSITIVE_INFINITY) < edge,
      ),
  );
export const EnergyResultsSliceSchema = z
  .object({
    quarterlyCostMultiplier: BinnedResultDistributionSchema,
    netLoadPercentiles: z
      .array(
        z
          .object({
            balancingAuthority: shortText,
            values: z
              .array(
                z
                  .object({
                    percentile: z.number().min(0).max(100),
                    netLoadMwh: finite,
                  })
                  .strict(),
              )
              .min(1)
              .max(16)
              .refine((values) => {
                const percentiles = values.map((value) => value.percentile);
                return (
                  new Set(percentiles).size === percentiles.length &&
                  percentiles.every(
                    (percentile, index) =>
                      index === 0 ||
                      (percentiles[index - 1] ?? Infinity) < percentile,
                  )
                );
              }),
          })
          .strict(),
      )
      .min(1)
      .max(100)
      .refine(
        (groups) =>
          new Set(groups.map((group) => group.balancingAuthority)).size ===
          groups.length,
      ),
  })
  .strict();
export const MarketResultsSliceSchema = z
  .object({
    factorFans: z
      .array(
        z
          .object({
            symbol: shortText,
            unit: shortText,
            xValues: z.array(finite).min(2).max(64),
            bands: z
              .array(
                z
                  .object({
                    percentile: z.number().int().min(1).max(99),
                    values: z.array(finite).min(2).max(64),
                  })
                  .strict(),
              )
              .min(3)
              .max(5)
              .refine((bands) => {
                const percentiles = bands.map((band) => band.percentile);
                return (
                  [10, 50, 90].every((required) =>
                    percentiles.includes(required),
                  ) &&
                  new Set(percentiles).size === percentiles.length
                );
              }),
          })
          .strict()
          .refine(
            (factor) =>
              factor.xValues.every(
                (value, index) =>
                  index === 0 ||
                  (factor.xValues[index - 1] ?? Number.POSITIVE_INFINITY) <
                    value,
              ) &&
              factor.bands.every(
                (band) => band.values.length === factor.xValues.length,
              ),
          ),
      )
      .min(1)
      .max(16)
      .refine(
        (factors) =>
          new Set(factors.map((factor) => factor.symbol)).size ===
          factors.length,
      ),
    correlation: z
      .object({
        factors: z.array(shortText).min(1).max(16),
        matrix: z
          .array(
            z
              .array(z.number().min(-1).max(1))
              .min(1)
              .max(16),
          )
          .min(1)
          .max(16),
      })
      .strict()
      .refine(
        ({ factors, matrix }) =>
          new Set(factors).size === factors.length &&
          matrix.length === factors.length &&
          matrix.every((row) => row.length === factors.length),
      )
      .refine(({ matrix }) =>
        matrix.every((row, rowIndex) =>
          row.every((value, columnIndex) => {
            const reciprocal = matrix[columnIndex]?.[rowIndex];
            return (
              reciprocal !== undefined &&
              Math.abs(value - reciprocal) <= 0.001 &&
              (rowIndex !== columnIndex || Math.abs(value - 1) <= 0.001)
            );
          }),
        ),
      ),
  })
  .strict()
  .refine(
    ({ factorFans, correlation }) =>
      factorFans.length === correlation.factors.length &&
      factorFans.every((factor) => correlation.factors.includes(factor.symbol)),
  );
export type EnergyResultsSlice = z.infer<typeof EnergyResultsSliceSchema>;
export type MarketResultsSlice = z.infer<typeof MarketResultsSliceSchema>;
export const RunResultsResponseSchema = RunSummarySchema.extend({
  energy: EnergyResultsSliceSchema.optional(),
  market: MarketResultsSliceSchema.optional(),
  provenance: z
    .object({
      snapshotId: id,
      engineVersion: z.string().min(1).max(64),
      seed: u64Seed,
      assumptionIds: z
        .array(id)
        .max(100)
        .refine((ids) => new Set(ids).size === ids.length),
    })
    .strict(),
}).strict();
export const RunSamplesQuerySchema = z
  .object({
    metric: z.string().min(1).max(64),
    chunk: queryInt(0, 1_000_000),
    limit: queryInt(1, 1000).default(500),
  })
  .strict();
export const RunSamplesResponseSchema = z
  .object({
    runId: id,
    metric: z.string().min(1).max(64),
    chunk: boundedInt(0, 1_000_000),
    samples: z.array(finite).max(1000),
    nextChunk: boundedInt(0, 1_000_000).nullable(),
  })
  .strict();
export const CompareRunsQuerySchema = z
  .object({
    ids: z
      .string()
      .min(1)
      .max(200)
      .transform((value) => value.split(','))
      .pipe(
        z
          .array(runId)
          .min(2)
          .max(3)
          .refine((ids) => new Set(ids).size === ids.length),
      ),
  })
  .strict();
export const CompareRunsResponseSchema = z
  .object({
    runs: z.array(RunSummarySchema).min(2).max(3),
    deltas: z
      .array(z.object({ runId: id, metric: z.string().min(1).max(64), value: finite }).strict())
      .max(30),
  })
  .strict();
export const ExportRunQuerySchema = z.object({ format: z.enum(['json', 'csv']) }).strict();
export const RunExportResponseSchema = z.union([RunSummarySchema, z.string().max(10_000_000)]);

export const DataSourceSchema = z
  .object({
    id,
    name: shortText,
    status: z.enum(['available', 'stale', 'unavailable']),
    retrievedAt: timestamp.nullable(),
    url: z.string().max(2048).optional(),
    license: z
      .object({
        text: z.string().max(1024),
        url: z.string().max(2048).optional(),
        retrieved: timestamp.nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const DataSourcesResponseSchema = z.object({ items: z.array(DataSourceSchema).max(100) }).strict();
const QualityStatsSchema = z
  .object({ mean: finite, std: z.number().min(0).max(1e15), p99: finite })
  .strict();
const QualityStatsMapSchema = z
  .record(z.string().min(1).max(128), QualityStatsSchema)
  .refine((record) => Object.keys(record).length <= 100);
export const DataQualityResponseSchema = z
  .object({
    batchId: id,
    stages: z
      .array(
        z
          .object({
            name: shortText,
            rowsIn: boundedInt(0, 100_000_000),
            rowsOut: boundedInt(0, 100_000_000),
            rejected: z
              .record(z.string().max(64), boundedInt(0, 100_000_000))
              .refine((record) => Object.keys(record).length <= 100),
          })
          .strict(),
      )
      .max(32),
    before: QualityStatsMapSchema.optional(),
    after: QualityStatsMapSchema.optional(),
  })
  .strict();
export const DataQualityListResponseSchema = z
  .object({ items: z.array(DataQualityResponseSchema).max(100) })
  .strict();
const CalibrationDensityHistogramSchema = z
  .object({
    edges: z.array(finite).min(2).max(1001),
    density: z.array(z.number().min(0).max(1e15)).min(1).max(1000),
  })
  .strict()
  .refine(
    (value) =>
      value.edges.length === value.density.length + 1 &&
      value.edges.every(
        (edge, index) =>
          index === 0 || (value.edges[index - 1] ?? Infinity) < edge,
      ),
  );
const CalibrationPdfSchema = z.array(z.number().min(0).max(1e15)).min(1).max(1000);
const CalibrationQQPlotSchema = z
  .object({
    theoretical: z.array(finite).min(2).max(1000),
    empirical: z.array(finite).min(2).max(1000),
  })
  .strict()
  .refine((value) => value.theoretical.length === value.empirical.length);
const ValidationStatusSchema = z.enum(['pass', 'fail', 'not_run']);
const CalibrationValidationSchema = z
  .object({
    coverage: z
      .object({
        p90Coverage: z.number().min(0).max(1),
        observations: boundedInt(0, 100_000_000),
        status: ValidationStatusSchema.optional(),
      })
      .strict()
      .optional(),
    backtest: z
      .object({
        exceptions: boundedInt(0, 100_000_000),
        observations: boundedInt(0, 100_000_000),
        pValue: z.number().min(0).max(1),
        status: ValidationStatusSchema.optional(),
      })
      .strict()
      .optional(),
    convergence: z
      .object({
        batches: boundedInt(0, 100_000),
        var99StdErr: z.number().min(0).max(1e15),
        status: ValidationStatusSchema.optional(),
      })
      .strict()
      .optional(),
    reproducibility: z
      .object({
        checked: z.boolean(),
        identical: z.boolean().optional(),
        status: ValidationStatusSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
const CalibrationFitGroupSchema = z
  .object({
    group: z.object({ mode: shortText, region: shortText }).strict(),
    n: boundedInt(0, 100_000_000),
    best: z
      .object({
        dist: z.enum(['lognormal', 'weibull', 'gamma']),
        aic: finite,
        ks: z.number().min(0).max(1),
      })
      .strict(),
    histogram: CalibrationDensityHistogramSchema.optional(),
    fittedPdf: CalibrationPdfSchema.optional(),
    qqPlot: CalibrationQQPlotSchema.optional(),
    holdout: z
      .object({
        p90Coverage: z.number().min(0).max(1),
        n: boundedInt(0, 100_000_000),
      })
      .strict()
      .optional(),
    fallbackFrom: z.string().max(256).nullable().optional(),
  })
  .strict()
  .refine(
    (group) =>
      group.histogram === undefined ||
      group.fittedPdf === undefined ||
      group.histogram.density.length === group.fittedPdf.length,
  );
export const CalibrationResponseSchema = z
  .object({
    snapshotId: id,
    calibrated: z.boolean(),
    groups: boundedInt(0, 10000),
    fallbackCount: boundedInt(0, 10000),
    version: z.string().max(64),
    fitGroups: z.array(CalibrationFitGroupSchema).max(10000).optional(),
    validation: CalibrationValidationSchema.optional(),
  })
  .strict();
export const IngestRequestSchema = z
  .object({
    sources: z
      .array(z.enum(['shipments', 'market_prices', 'weather', 'grid']))
      .min(1)
      .max(4),
  })
  .strict();
export const IngestResponseSchema = z.object({ batchId: id, status: z.enum(['queued', 'running']) }).strict();
export const AssumptionResponseSchema = z
  .object({
    id,
    key: shortText,
    value: z.union([z.string().max(256), finite, z.boolean()]),
    unit: z.string().max(32),
    source: z.string().max(128),
    rationale: z.string().max(2048).optional(),
    updatedAt: timestamp,
  })
  .strict();
export const AssumptionsResponseSchema = z
  .object({ items: z.array(AssumptionResponseSchema).max(1000) })
  .strict();
export const AssumptionWriteSchema = z
  .object({
    key: shortText,
    value: z.union([z.string().max(256), finite, z.boolean()]),
    unit: z.string().max(32),
    rationale: z.string().min(1).max(2048),
    source: z.string().min(1).max(128),
  })
  .strict();
export const HealthResponseSchema = z.object({ status: z.literal('ok') }).strict();
export const ReadyResponseSchema = z
  .object({
    postgres: z.boolean(),
    mongo: z.boolean(),
    amqp: z.boolean(),
    migrations: z.boolean(),
    engineOnline: z.boolean(),
  })
  .strict();

// Each endpoint entry records the request and success body schemas for route handlers.
export const RestEndpointSchemas = Object.freeze({
  'POST /auth/register': { body: RegisterRequestSchema, response: AuthResponseSchema },
  'POST /auth/login': { body: LoginRequestSchema, response: AuthResponseSchema },
  'POST /auth/judge-demo': { body: JudgeDemoRequestSchema, response: JudgeDemoResponseSchema },
  'GET /auth/me': { response: MeResponseSchema },
  'POST /ws-ticket': { body: WsTicketRequestSchema, response: WsTicketResponseSchema },
  'GET /entities/:kind': {
    params: EntityParamsSchema,
    query: PaginationQuerySchema,
    response: EntityListResponseSchema,
  },
  'GET /entities/:kind/:id': { params: EntityParamsSchema, response: EntityResponseSchema },
  'POST /entities/:kind': {
    params: EntityParamsSchema,
    body: EntityCreateSchema,
    response: EntityResponseSchema,
  },
  'PUT /entities/:kind/:id': {
    params: EntityParamsSchema,
    body: EntityUpdateSchema,
    response: EntityResponseSchema,
  },
  'DELETE /entities/:kind/:id': {
    params: EntityParamsSchema,
    response: z.object({ deleted: z.literal(true) }).strict(),
  },
  'GET /scenarios': { query: PaginationQuerySchema, response: ScenarioListResponseSchema },
  'POST /scenarios': { body: ScenarioCreateRequestSchema, response: ScenarioResponseSchema },
  'GET /scenarios/:id': { params: ScenarioParamsSchema, response: ScenarioResponseSchema },
  'PUT /scenarios/:id': {
    params: ScenarioParamsSchema,
    body: ScenarioUpdateRequestSchema,
    response: ScenarioResponseSchema,
  },
  'POST /scenarios/:id/clone': {
    params: ScenarioParamsSchema,
    body: ScenarioCloneRequestSchema,
    response: ScenarioResponseSchema,
  },
  'POST /scenarios/presets/:preset': {
    params: ScenarioPresetParamsSchema,
    body: ScenarioPresetRequestSchema,
    response: ScenarioResponseSchema,
  },
  'POST /runs': { body: StartRunRequestSchema, response: z.object({ runId: id }).strict() },
  'GET /runs': { query: RunListQuerySchema, response: RunListResponseSchema },
  'GET /runs/:id': { params: RunParamsSchema, response: RunResponseSchema },
  'POST /runs/:id/cancel': {
    params: RunParamsSchema,
    body: CancelRunRequestSchema,
    response: CancelRunResponseSchema,
  },
  'GET /runs/:id/results': { params: RunParamsSchema, response: RunResultsResponseSchema },
  'GET /runs/:id/samples': {
    params: RunParamsSchema,
    query: RunSamplesQuerySchema,
    response: RunSamplesResponseSchema,
  },
  'GET /runs/compare': { query: CompareRunsQuerySchema, response: CompareRunsResponseSchema },
  'GET /data/sources': { response: DataSourcesResponseSchema },
  'GET /data/quality': {
    query: PaginationQuerySchema,
    response: DataQualityListResponseSchema,
  },
  'GET /data/calibration': { response: CalibrationResponseSchema },
  'POST /data/ingest': { body: IngestRequestSchema, response: IngestResponseSchema },
  'GET /assumptions': { response: AssumptionsResponseSchema },
  'GET /assumptions/export': { response: AssumptionsResponseSchema },
  'POST /assumptions': { body: AssumptionWriteSchema, response: AssumptionResponseSchema },
  'PUT /assumptions/:id': {
    params: AssumptionParamsSchema,
    body: AssumptionWriteSchema,
    response: AssumptionResponseSchema,
  },
  'GET /runs/:id/export': {
    params: RunParamsSchema,
    query: ExportRunQuerySchema,
    response: RunExportResponseSchema,
  },
  'GET /health': { response: HealthResponseSchema },
  'GET /ready': { response: ReadyResponseSchema },
});

export const EngineMessageSchemas = Object.freeze({
  'simulate-job': SimulateJobSchema,
  'run-started': RunStartedEventSchema,
  'run-progress': ProgressEventSchema,
  'run-completed': RunCompletedEventSchema,
  'run-failed': RunFailedEventSchema,
  'run-cancelled': RunCancelledEventSchema,
  'calibration-completed': CalibrationCompletedEventSchema,
  'calibration-failed': CalibrationFailedEventSchema,
  'run-summary': RunSummarySchema,
});
