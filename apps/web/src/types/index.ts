import {
  ApiErrorSchema,
  AssumptionResponseSchema,
  AssumptionsResponseSchema,
  AssumptionWriteSchema,
  AuthResponseSchema,
  CalibrationResponseSchema,
  CancelRunResponseSchema,
  CompareRunsQuerySchema,
  CompareRunsResponseSchema,
  DataQualityResponseSchema,
  DataSourceSchema,
  DataSourcesResponseSchema,
  EngineEventSchema,
  EngineRunErrorCodeSchema,
  EngineScenarioConfigSchema,
  EntityCreateSchema,
  EntityKindSchema,
  EntityListResponseSchema,
  EntityResponseSchema,
  EntityUpdateSchema,
  HealthResponseSchema,
  IngestRequestSchema,
  IngestResponseSchema,
  JudgeDemoResponseSchema,
  LoginRequestSchema,
  MeResponseSchema,
  MitigationTypeSchema,
  PaginationQuerySchema,
  ProgressEventSchema,
  ReadyResponseSchema,
  RegisterRequestSchema,
  RestEndpointSchemas,
  RunCancelledEventSchema,
  RunCompletedEventSchema,
  RunFailedEventSchema,
  RunListQuerySchema,
  RunListResponseSchema,
  RunResponseSchema,
  RunResultsResponseSchema,
  RunSamplesQuerySchema,
  RunSamplesResponseSchema,
  RunSettingsSchema,
  RunStartedEventSchema,
  RunStatusSchema,
  RunSummarySchema,
  ScenarioCloneRequestSchema,
  ScenarioConfigSchema,
  ScenarioCreateRequestSchema,
  ScenarioListResponseSchema,
  ScenarioParamsSchema,
  ScenarioPresetParamsSchema,
  ScenarioResponseSchema,
  ScenarioUpdateRequestSchema,
  StartRunRequestSchema,
  StateEventSchema,
  UserResponseSchema,
  UserRoleSchema,
  WsTicketResponseSchema,
} from '@meridian/contracts'
import { z } from 'zod'

export type LoginRequest = z.infer<typeof LoginRequestSchema>
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>
export type AuthResponse = z.infer<typeof AuthResponseSchema>
export type AuthSession = AuthResponse
export type JudgeDemoResponse = z.infer<typeof JudgeDemoResponseSchema>
export type User = z.infer<typeof UserResponseSchema>
export type MeResponse = z.infer<typeof MeResponseSchema>
export type UserRole = z.infer<typeof UserRoleSchema>
export type WsTicketResponse = z.infer<typeof WsTicketResponseSchema>

export type ScenarioResponse = z.infer<typeof ScenarioResponseSchema>
export type Scenario = ScenarioResponse
export type ScenarioDetailResponse = ScenarioResponse
export type ScenarioVersion = ScenarioResponse
export type ScenarioConfig = z.infer<typeof ScenarioConfigSchema>
export type ScenarioVersionConfig = ScenarioConfig
export type ScenarioCreateRequest = z.infer<typeof ScenarioCreateRequestSchema>
export type ScenarioUpdateRequest = z.infer<typeof ScenarioUpdateRequestSchema>
export type ScenarioCloneRequest = z.infer<typeof ScenarioCloneRequestSchema>
export type ScenarioListResponse = z.infer<typeof ScenarioListResponseSchema>
export type ScenarioParams = z.infer<typeof ScenarioParamsSchema>
export type ScenarioPresetParams = z.infer<typeof ScenarioPresetParamsSchema>
export type ScenarioPreset = ScenarioPresetParams
export type ScenarioPresetName = ScenarioPresetParams['preset']
export type EngineScenarioConfig = z.infer<typeof EngineScenarioConfigSchema>
export type CopulaConfig = ScenarioConfig['copula']
export type MarketFactorConfig = ScenarioConfig['marketFactors'][number]
export type OrderConfig = ScenarioConfig['orders'][number]
export type Mitigation = ScenarioConfig['mitigations'][number]
export type MitigationType = z.infer<typeof MitigationTypeSchema>

export type StartRunRequest = z.infer<typeof StartRunRequestSchema>
export type CreateRunRequest = StartRunRequest
export type RunSettings = z.infer<typeof RunSettingsSchema>
export type RunResponse = z.infer<typeof RunResponseSchema>
export type RunSummary = z.infer<typeof RunSummarySchema>
export type RunStatus = z.infer<typeof RunStatusSchema>
export type RunAcceptedResponse = z.infer<(typeof RestEndpointSchemas)['POST /runs']['response']>
export type RunListQuery = z.infer<typeof RunListQuerySchema>
export type RunListResponse = z.infer<typeof RunListResponseSchema>
export type CancelRunResponse = z.infer<typeof CancelRunResponseSchema>
export type RunSamplesQuery = z.infer<typeof RunSamplesQuerySchema>
export type RunSamplesResponse = z.infer<typeof RunSamplesResponseSchema>
export type CompareRunsQuery = z.infer<typeof CompareRunsQuerySchema>
export type CompareQuery = CompareRunsQuery
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>

export type RunResults = z.infer<typeof RunResultsResponseSchema>
export type Kpis = RunResults['kpis']
export type Contribution = RunResults['contributions']['supply']
export type Contributions = RunResults['contributions']
export type Histogram = RunResults['histogram']
export type PerOrderResult = RunResults['perOrder'][number]
export type Convergence = RunResults['convergence']
export type Timings = RunResults['timings']
export type Provenance = RunResults['provenance']

export type CompareResult = z.infer<typeof CompareRunsResponseSchema>
export type CompareRun = CompareResult['runs'][number]
export type CompareDelta = CompareResult['deltas'][number]

export type HealthResponse = z.infer<typeof HealthResponseSchema>
export type ReadyResponse = z.infer<typeof ReadyResponseSchema>

export type ApiError = z.infer<typeof ApiErrorSchema>
export type ErrorEnvelope = ApiError
export type ApiErrorCode = z.infer<typeof ApiErrorSchema>['error']['code']
export type ErrorCode = ApiErrorCode
export type RunErrorCode = z.infer<typeof EngineRunErrorCodeSchema>

export type EngineEvent = z.infer<typeof EngineEventSchema>
export type WsEvent = EngineEvent
export type StateEvent = z.infer<typeof StateEventSchema>
export type RunStartedEvent = z.infer<typeof RunStartedEventSchema>
export type RunProgressEvent = z.infer<typeof ProgressEventSchema>
export type RunCompletedEvent = z.infer<typeof RunCompletedEventSchema>
export type RunFailedEvent = z.infer<typeof RunFailedEventSchema>
export type RunCancelledEvent = z.infer<typeof RunCancelledEventSchema>

export type EntityKind = z.infer<typeof EntityKindSchema>
export type EntityCreate = z.infer<typeof EntityCreateSchema>
export type EntityUpdate = z.infer<typeof EntityUpdateSchema>
export type EntityResponse = z.infer<typeof EntityResponseSchema>
export type EntityListResponse = z.infer<typeof EntityListResponseSchema>

export type DataSource = z.infer<typeof DataSourceSchema>
export type DataSourcesResponse = z.infer<typeof DataSourcesResponseSchema>
export type DataQualityResponse = z.infer<typeof DataQualityResponseSchema>
export type DataQualityStage = DataQualityResponse['stages'][number]
export type CalibrationResponse = z.infer<typeof CalibrationResponseSchema>
export type CalibrationFitGroup = NonNullable<CalibrationResponse['fitGroups']>[number]
export type CalibrationValidation = NonNullable<CalibrationResponse['validation']>
export type QualityStats = NonNullable<DataQualityResponse['before']>[string]

export type IngestRequest = z.infer<typeof IngestRequestSchema>
export type IngestResponse = z.infer<typeof IngestResponseSchema>

export type Assumption = z.infer<typeof AssumptionResponseSchema>
export type AssumptionsResponse = z.infer<typeof AssumptionsResponseSchema>
export type AssumptionWrite = z.infer<typeof AssumptionWriteSchema>
