import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
import MarketPage from './MarketPage'

vi.mock('react-chartjs-2', async () => {
  const React = await import('react')
  return {
    Line: () => React.createElement('div', { 'data-testid': 'market-fan' }),
  }
})

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

const market = {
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
      symbol: 'EUR/USD',
      unit: 'rate',
      xValues: [0, 63],
      bands: [
        { percentile: 10, values: [1, 0.9] },
        { percentile: 50, values: [1, 1.1] },
        { percentile: 90, values: [1, 1.2] },
      ],
    },
  ],
  correlation: {
    factors: ['COPPER', 'EUR/USD'],
    matrix: [
      [1, -0.5],
      [-0.5, 1],
    ],
  },
}

function renderAt() {
  const router = createMemoryRouter(
    [{ path: '/market/:runId', element: <MarketPage /> }],
    { initialEntries: [`/market/${FIXTURE_RUN_ID}`] },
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
      HttpResponse.json(runResults({ market })),
    ),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('MarketPage', () => {
  it('renders factor percentile fans and the supplied correlation matrix', async () => {
    let sampleCalls = 0
    server.use(
      http.get('/api/v1/runs/:id/samples', () => {
        sampleCalls += 1
        return HttpResponse.json({
          runId: FIXTURE_RUN_ID,
          metric: 'market',
          chunk: 0,
          samples: [],
          nextChunk: null,
        })
      }),
    )

    renderAt()

    expect(await screen.findByRole('heading', { name: 'Market' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'COPPER factor fan' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'EUR/USD factor fan' })).toBeVisible()
    expect(screen.getAllByTestId('market-fan')).toHaveLength(2)

    const heatmap = screen.getByRole('region', {
      name: 'Market-factor correlation',
    })
    expect(
      within(heatmap).getByRole('img', { name: 'Market-factor correlation' }),
    ).toBeInTheDocument()
    fireEvent.click(
      within(heatmap).getByRole('button', { name: 'Show data table' }),
    )
    const table = within(heatmap).getByRole('table', {
      name: 'Market-factor correlation data',
    })
    expect(within(table).getByRole('columnheader', { name: 'COPPER' })).toBeVisible()
    expect(within(table).getByRole('columnheader', { name: 'EUR/USD' })).toBeVisible()
    expect(within(table).getAllByText('-0.5')).toHaveLength(2)
    expect(sampleCalls).toBe(0)
  })

  it('shows an explicit state when the market result slice is absent', async () => {
    server.use(
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(runResults({ market: undefined })),
      ),
    )

    renderAt()

    expect(
      await screen.findByText('Market result slices are not available for this run.'),
    ).toBeVisible()
  })
})
