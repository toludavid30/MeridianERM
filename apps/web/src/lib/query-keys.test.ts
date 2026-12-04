import { describe, expect, it } from 'vitest'
import {
  ENTITY_STALE_TIME,
  RESULTS_STALE_TIME,
  isResultsQueryKey,
  queryKeys,
  staleTimeForQueryKey,
} from './query-keys'

describe('queryKeys', () => {
  it('scopes user-owned keys by userId', () => {
    expect(queryKeys.runs('user-a')).toEqual(['runs', 'user-a'])
    expect(queryKeys.run('user-a', 'run-1')).toEqual(['runs', 'user-a', 'run-1'])
    expect(queryKeys.results('user-a', 'run-1')).toEqual([
      'results',
      'user-a',
      'run-1',
    ])
    expect(queryKeys.scenarios('user-a')).toEqual(['scenarios', 'user-a'])
    expect(queryKeys.compare('user-a', ['run-1', 'run-2'])).toEqual([
      'compare',
      'user-a',
      'run-1',
      'run-2',
    ])
    expect(queryKeys.entities('user-a', 'suppliers')).toEqual([
      'entities',
      'user-a',
      'suppliers',
    ])
    expect(queryKeys.entity('user-a', 'suppliers', '1')).toEqual([
      'entities',
      'user-a',
      'suppliers',
      '1',
    ])
  })

  it('keeps different users in separate cache namespaces', () => {
    expect(queryKeys.runs('user-a')).not.toEqual(queryKeys.runs('user-b'))
    expect(queryKeys.run('user-a', 'run-1')).not.toEqual(
      queryKeys.run('user-b', 'run-1'),
    )
    expect(queryKeys.results('user-a', 'run-1')).not.toEqual(
      queryKeys.results('user-b', 'run-1'),
    )
    expect(queryKeys.compare('user-a', ['run-1', 'run-2'])).not.toEqual(
      queryKeys.compare('user-b', ['run-1', 'run-2']),
    )
  })

  it('includes list filters in the key', () => {
    expect(queryKeys.runs('user-a', { limit: 10 })).toEqual([
      'runs',
      'user-a',
      { limit: 10 },
    ])
    expect(
      queryKeys.entities('user-a', 'suppliers', { limit: 10, cursor: 'next' }),
    ).toEqual([
      'entities',
      'user-a',
      'suppliers',
      { limit: 10, cursor: 'next' },
    ])
  })

  it('marks results as immutable and entities as short-lived', () => {
    const resultKey = queryKeys.results('user-a', 'run-1')
    const entityKey = queryKeys.entities('user-a', 'suppliers')

    expect(isResultsQueryKey(resultKey)).toBe(true)
    expect(isResultsQueryKey(entityKey)).toBe(false)
    expect(staleTimeForQueryKey(resultKey)).toBe(RESULTS_STALE_TIME)
    expect(staleTimeForQueryKey(entityKey)).toBe(ENTITY_STALE_TIME)
    expect(ENTITY_STALE_TIME).toBeLessThan(5 * 60_000)
  })
})
