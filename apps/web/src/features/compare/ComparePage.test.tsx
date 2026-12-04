import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { useAuthStore } from '../../stores/auth'
import {
  FIXTURE_RUN_ID,
  OTHER_RUN_ID,
  runResponse,
  runResults,
} from '../../test-fixtures/run-results'
import { server } from '../../test-setup'
import type { RunResponse } from '../../types'

vi.mock('../../lib/live-client', () => ({
  liveClient: { start: vi.fn(), stop: vi.fn() },
}))

vi.mock('react-chartjs-2', async () => {
  const React = await import('react')

  return {
    Bar: function MockBar({ data }: { data: { datasets: Array<{ label: string }> } }) {
      return React.createElement('div', {
        'data-testid': 'bar-chart',
        'data-series': JSON.stringify(data.datasets.map((dataset) => dataset.label)),
      })
    },
    Line: function MockLine() {
      return React.createElement('div', { 'data-testid': 'line-chart' })
    },
  }
})

const THIRD_RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAX'
const FOURTH_RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAY'
const MALFORMED_ID = 'not-a-run'

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

function summary(runId: string, histogramEdges = [0, 100, 200]) {
  const { provenance, ...result } = runResults({
    _id: runId,
    histogram: {
      metric: 'earningsShortfall',
      edges: histogramEdges,
      counts: [5, 5],
    },
  })
  expect(provenance).toBeDefined()
  return result
}

function listedRun(id: string, index: number): RunResponse {
  return runResponse({
    id,
    status: 'completed',
    scenarioVersionId: `scenario-${index}`,
    createdAt: `2026-10-${String(index + 1).padStart(2, '0')}T10:00:00.000Z`,
    isTemplate: false,
  })
}

function compareResponse(ids: string[]) {
  return {
    runs: ids.map((id) => summary(id)),
    deltas: [
      { runId: ids[1] ?? ids[0] ?? '', metric: 'var95', value: 125_000 },
      {
        runId: ids[1] ?? ids[0] ?? '',
        metric: 'dual_source P-17',
        value: -7,
      },
    ],
  }
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  useAuthStore.getState().setSession({
    token: 'test-token',
    user: { id: 'user-1', email: 'analyst@meridian.test', role: 'analyst' },
  })
  server.use(
    http.get('/api/v1/ready', () => HttpResponse.json(ready)),
    http.get('/api/v1/runs', () =>
      HttpResponse.json({
        items: [
          listedRun(FIXTURE_RUN_ID, 1),
          listedRun(OTHER_RUN_ID, 2),
          listedRun(THIRD_RUN_ID, 3),
          listedRun(FOURTH_RUN_ID, 4),
        ],
        nextCursor: null,
      }),
    ),
    http.get('/api/v1/runs/compare', ({ request }) => {
      const ids = new URL(request.url).searchParams.get('ids')?.split(',') ?? []
      return HttpResponse.json(compareResponse(ids))
    }),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('compare page', () => {
  it('deduplicates duplicate URL IDs before querying and shows summaries', async () => {
    let requestedIds = ''
    server.use(
      http.get('/api/v1/runs/compare', ({ request }) => {
        requestedIds = new URL(request.url).searchParams.get('ids') ?? ''
        return HttpResponse.json(compareResponse(requestedIds.split(',')))
      }),
    )

    renderAt(
      `/compare?ids=${FIXTURE_RUN_ID},${FIXTURE_RUN_ID},${OTHER_RUN_ID}`,
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Overlaid earnings shortfall distributions',
      }),
    ).toBeVisible()
    expect(requestedIds).toBe(`${FIXTURE_RUN_ID},${OTHER_RUN_ID}`)
    expect(screen.getByText('ΔVaR95')).toBeVisible()
    expect(screen.getByText('dual_source P-17')).toBeVisible()
    expect(screen.getByText('Mitigation')).toBeVisible()
  })

  it('caps four valid IDs at three in the canonical URL and request', async () => {
    let requestedIds = ''
    server.use(
      http.get('/api/v1/runs/compare', ({ request }) => {
        requestedIds = new URL(request.url).searchParams.get('ids') ?? ''
        return HttpResponse.json(compareResponse(requestedIds.split(',')))
      }),
    )
    const router = renderAt(
      `/compare?ids=${FIXTURE_RUN_ID},${OTHER_RUN_ID},${THIRD_RUN_ID},${FOURTH_RUN_ID}`,
    )

    await screen.findByRole('heading', {
      name: 'Overlaid earnings shortfall distributions',
    })
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        `?ids=${FIXTURE_RUN_ID}%2C${OTHER_RUN_ID}%2C${THIRD_RUN_ID}`,
      )
    })
    expect(requestedIds).toBe(
      `${FIXTURE_RUN_ID},${OTHER_RUN_ID},${THIRD_RUN_ID}`,
    )
  })

  it('prompts for a second run when only one valid ID is selected', async () => {
    let compareCalls = 0
    server.use(
      http.get('/api/v1/runs/compare', () => {
        compareCalls += 1
        return HttpResponse.json(compareResponse([]))
      }),
    )

    renderAt(`/compare?ids=${FIXTURE_RUN_ID}`)

    expect(await screen.findByText('Select one more completed run to compare.')).toBeVisible()
    expect(compareCalls).toBe(0)
    expect(await screen.findByRole('checkbox', { name: new RegExp(FIXTURE_RUN_ID) })).toBeVisible()
  })

  it('rejects malformed IDs without querying runs or comparison endpoints', async () => {
    let runsCalls = 0
    let compareCalls = 0
    server.use(
      http.get('/api/v1/runs', () => {
        runsCalls += 1
        return HttpResponse.json({ items: [], nextCursor: null })
      }),
      http.get('/api/v1/runs/compare', () => {
        compareCalls += 1
        return HttpResponse.json(compareResponse([]))
      }),
    )

    renderAt(`/compare?ids=${MALFORMED_ID},${OTHER_RUN_ID}`)

    expect(
      await screen.findByText(
        'The current selection is invalid. Choose runs below to replace it.',
      ),
    ).toBeVisible()
    expect(screen.queryByText(MALFORMED_ID)).not.toBeInTheDocument()
    expect(runsCalls).toBe(0)
    expect(compareCalls).toBe(0)
  })

  it('shows one unavailable state for the whole comparison on 403 or 404', async () => {
    let responseCount = 0
    server.use(
      http.get('/api/v1/runs/compare', () => {
        responseCount += 1
        return HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'do not reveal run details' } },
          { status: 404 },
        )
      }),
    )

    renderAt(`/compare?ids=${FIXTURE_RUN_ID},${OTHER_RUN_ID}`)

    expect(
      await screen.findByRole('heading', {
        name: "This item isn't available",
      }),
    ).toBeVisible()
    expect(screen.queryByText('do not reveal run details')).not.toBeInTheDocument()
    expect(responseCount).toBe(1)
  })

  it('shows the common-bin-edges requirement instead of rebinning', async () => {
    server.use(
      http.get('/api/v1/runs/compare', () =>
        HttpResponse.json({
          runs: [
            summary(FIXTURE_RUN_ID, [0, 100, 200]),
            summary(OTHER_RUN_ID, [0, 50, 200]),
          ],
          deltas: [],
        }),
      ),
    )

    renderAt(`/compare?ids=${FIXTURE_RUN_ID},${OTHER_RUN_ID}`)

    expect(
      await screen.findByText('contract: common bin edges'),
    ).toBeVisible()
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument()
  })

  it('updates URL selection through the run picker and stays inside ResultsLayout', async () => {
    const router = renderAt('/compare')

    const runOne = await screen.findByRole('checkbox', { name: new RegExp(FIXTURE_RUN_ID) })
    const runTwo = screen.getByRole('checkbox', { name: new RegExp(OTHER_RUN_ID) })
    fireEvent.click(runOne)
    await waitFor(() => {
      expect(router.state.location.search).toContain(FIXTURE_RUN_ID)
    })
    fireEvent.click(runTwo)

    await screen.findByRole('heading', {
      name: 'Overlaid earnings shortfall distributions',
    })
    expect(router.state.location.search).toContain(FIXTURE_RUN_ID)
    expect(router.state.location.search).toContain(OTHER_RUN_ID)
    expect(
      await screen.findByRole('note', { name: 'Limitations' }),
    ).toBeVisible()
  })
})
