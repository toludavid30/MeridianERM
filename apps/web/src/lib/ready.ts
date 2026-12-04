import { ReadyResponseSchema } from '@meridian/contracts'
import { useQuery } from '@tanstack/react-query'
import type { ReadyResponse } from '../types'
import { apiGet } from './api-client'
import { queryKeys } from './query-keys'

export const READY_POLL_INTERVAL_MS = 10_000

export const ENGINE_OFFLINE_MESSAGE =
  'Live simulation is unavailable; showing precomputed results.'

export const UNREACHABLE_MESSAGE =
  'Service status is unreachable. Showing precomputed results; live simulation may be unavailable.'

export const CHECKING_MESSAGE = 'Checking live simulation availability...'

export type ReadyStatus = 'loading' | 'online' | 'engine-offline' | 'unreachable'

export interface ReadyState {
  status: ReadyStatus
  engineOnline: boolean
  canRun: boolean
  reason: string | null
  data: ReadyResponse | undefined
}

export function useReady(): ReadyState {
  const query = useQuery({
    queryKey: queryKeys.ready(),
    queryFn: ({ signal }) => apiGet('/ready', ReadyResponseSchema, { signal }),
    staleTime: 0,
    retry: false,
    // refetchIntervalInBackground defaults to false, which pauses polling in a hidden tab.
    refetchInterval: READY_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })

  if (query.isError) {
    return {
      status: 'unreachable',
      engineOnline: false,
      canRun: false,
      reason: UNREACHABLE_MESSAGE,
      data: undefined,
    }
  }

  if (!query.data) {
    return {
      status: 'loading',
      engineOnline: false,
      canRun: false,
      reason: CHECKING_MESSAGE,
      data: undefined,
    }
  }

  if (!query.data.engineOnline) {
    return {
      status: 'engine-offline',
      engineOnline: false,
      canRun: false,
      reason: ENGINE_OFFLINE_MESSAGE,
      data: query.data,
    }
  }

  return {
    status: 'online',
    engineOnline: true,
    canRun: true,
    reason: null,
    data: query.data,
  }
}

export function useCanRun(): boolean {
  return useReady().canRun
}
