import {
  AssumptionsResponseSchema,
  CalibrationResponseSchema,
  DataQualityListResponseSchema,
  DataSourcesResponseSchema,
} from '@meridian/contracts'
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../../lib/api-client'
import { ENTITY_STALE_TIME, queryKeys } from '../../lib/query-keys'

export function useMethodSources(userId: string | null) {
  return useQuery({
    queryKey: userId
      ? queryKeys.methods(userId, 'sources')
      : (['methods', 'unauthenticated', 'sources'] as const),
    queryFn: ({ signal }) =>
      apiGet('/data/sources', DataSourcesResponseSchema, { signal }),
    enabled: userId !== null,
    staleTime: ENTITY_STALE_TIME,
  })
}

export function useMethodQuality(userId: string | null) {
  return useQuery({
    queryKey: userId
      ? queryKeys.methods(userId, 'quality')
      : (['methods', 'unauthenticated', 'quality'] as const),
    queryFn: ({ signal }) =>
      apiGet('/data/quality', DataQualityListResponseSchema, {
        query: { limit: 100 },
        signal,
      }),
    enabled: userId !== null,
    staleTime: ENTITY_STALE_TIME,
  })
}

export function useMethodCalibration(userId: string | null) {
  return useQuery({
    queryKey: userId
      ? queryKeys.methods(userId, 'calibration')
      : (['methods', 'unauthenticated', 'calibration'] as const),
    queryFn: ({ signal }) =>
      apiGet('/data/calibration', CalibrationResponseSchema, { signal }),
    enabled: userId !== null,
    staleTime: ENTITY_STALE_TIME,
  })
}

export function useMethodAssumptions(userId: string | null) {
  return useQuery({
    queryKey: userId
      ? queryKeys.methods(userId, 'assumptions')
      : (['methods', 'unauthenticated', 'assumptions'] as const),
    queryFn: ({ signal }) =>
      apiGet('/assumptions', AssumptionsResponseSchema, { signal }),
    enabled: userId !== null,
    staleTime: ENTITY_STALE_TIME,
  })
}
