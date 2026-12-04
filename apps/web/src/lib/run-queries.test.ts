import { describe, expect, it } from 'vitest'
import { OTHER_RUN_ID, runResponse } from '../test-fixtures/run-results'
import { pickLatestBaselineRun } from './run-queries'

describe('pickLatestBaselineRun', () => {
  it('prefers the newest template run over a newer run of the caller’s own', () => {
    const template = runResponse({
      id: 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV',
      isTemplate: true,
      createdAt: '2026-10-01T00:00:00.000Z',
    })
    const own = runResponse({
      id: OTHER_RUN_ID,
      isTemplate: false,
      createdAt: '2026-10-20T00:00:00.000Z',
    })

    expect(pickLatestBaselineRun([own, template])).toBe(template)
  })

  it('picks the newest of several template runs regardless of list order', () => {
    const older = runResponse({
      isTemplate: true,
      createdAt: '2026-09-01T00:00:00.000Z',
    })
    const newer = runResponse({
      id: OTHER_RUN_ID,
      isTemplate: true,
      createdAt: '2026-10-15T00:00:00.000Z',
    })

    expect(pickLatestBaselineRun([older, newer])?.id).toBe(OTHER_RUN_ID)
  })

  it('falls back to the newest completed run when no run is marked as a template', () => {
    const older = runResponse({ createdAt: '2026-08-01T00:00:00.000Z' })
    const newer = runResponse({
      id: OTHER_RUN_ID,
      createdAt: '2026-09-01T00:00:00.000Z',
    })

    expect(pickLatestBaselineRun([newer, older])?.id).toBe(OTHER_RUN_ID)
  })

  it('returns null when there are no runs', () => {
    expect(pickLatestBaselineRun([])).toBeNull()
  })
})
