import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../../stores/auth'
import {
  FIXTURE_RUN_ID,
  runResponse,
  runResults,
} from '../../test-fixtures/run-results'
import { server } from '../../test-setup'
import EnergyPage from './EnergyPage'

vi.mock('react-chartjs-2', async () => {
  const React = await import('react')
  return {
    Bar: () => React.createElement('div', { 'data-testid': 'energy-histogram' }),
  }
})

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

function renderAt() {
  const router = createMemoryRouter(
    [{ path: '/energy/:runId', element: <EnergyPage /> }],
    { initialEntries: [`/energy/${FIXTURE_RUN_ID}`] },
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useAuthStore.getState().setSession({
    token: 'test-token',
    user: { id: 'user-1', email: 'analyst@meridian.test', role: 'analyst' },
  })
  server.use(
    http.get('/api/v1/ready', () => HttpResponse.json(ready)),
    http.get('/api/v1/runs/:id', () =>
      HttpResponse.json(runResponse({ status: 'completed' })),
    ),
    http.get('/api/v1/runs/:id/results', () =>
      HttpResponse.json(
        runResults({
          energy: {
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
          },
        }),
      ),
    ),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('EnergyPage', () => {
  it('renders the binned cost distribution and supplied net-load percentiles', async () => {
    let sampleCalls = 0
    server.use(
      http.get('/api/v1/runs/:id/samples', () => {
        sampleCalls += 1
        return HttpResponse.json({
          runId: FIXTURE_RUN_ID,
          metric: 'energy',
          chunk: 0,
          samples: [],
          nextChunk: null,
        })
      }),
    )

    renderAt()

    expect(await screen.findByRole('heading', { name: 'Energy' })).toBeVisible()
    expect(screen.getByTestId('energy-histogram')).toBeInTheDocument()
    expect(screen.getByText('BA-West')).toBeVisible()
    expect(screen.getByText('P50')).toBeVisible()
    expect(screen.getByText('420')).toBeVisible()
    expect(screen.getByText('P95')).toBeVisible()
    expect(screen.getByText('680')).toBeVisible()

    const histogram = screen.getByRole('region', {
      name: 'Quarterly energy-cost multiplier distribution',
    })
    fireEvent.click(
      within(histogram).getByRole('button', { name: 'Show data table' }),
    )
    expect(
      within(histogram).getByRole('table', {
        name: 'Quarterly energy-cost multiplier distribution data',
      }),
    ).toBeVisible()
    expect(sampleCalls).toBe(0)
  })

  it('shows an explicit state when the energy result slice is absent', async () => {
    server.use(
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(runResults({ energy: undefined })),
      ),
    )

    renderAt()

    expect(
      await screen.findByText('Energy result slices are not available for this run.'),
    ).toBeVisible()
  })
})
