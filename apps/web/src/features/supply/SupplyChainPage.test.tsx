import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { useAuthStore } from '../../stores/auth'
import {
  FIXTURE_RUN_ID,
  runResponse,
  runResults,
} from '../../test-fixtures/run-results'
import { scenarioResponse } from '../../test-fixtures/scenario'
import { server } from '../../test-setup'

vi.mock('../../lib/live-client', () => ({
  liveClient: { start: vi.fn(), stop: vi.fn() },
}))

vi.mock('react-chartjs-2', async () => {
  const React = await import('react')

  return {
    Bar: function MockBar({ data }: { data: { labels?: unknown[] } }) {
      return React.createElement('div', {
        'data-testid': 'bar-chart',
        'data-labels': JSON.stringify(data.labels ?? []),
      })
    },
    Line: function MockLine() {
      return React.createElement('div', { 'data-testid': 'line-chart' })
    },
  }
})

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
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
    http.get('/api/v1/runs/:id', () =>
      HttpResponse.json(
        runResponse({
          status: 'completed',
          scenarioVersionId: '42',
          isTemplate: false,
        }),
      ),
    ),
    http.get('/api/v1/runs/:id/results', () =>
      HttpResponse.json(runResults()),
    ),
    http.get('/api/v1/scenarios/42', () =>
      HttpResponse.json(scenarioResponse()),
    ),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('supply chain page', () => {
  it('renders per-order API data and updates release timing from the confidence slider', async () => {
    renderAt(`/supply/${FIXTURE_RUN_ID}`)

    expect(
      await screen.findByRole('heading', { name: 'Supply Chain' }),
    ).toBeVisible()
    expect(screen.getByText('93%')).toBeVisible()
    expect(screen.getByText('8 days')).toBeVisible()
    expect(screen.getByText('7%')).toBeVisible()
    expect(screen.getByText('Day 33 from run start')).toBeVisible()

    const slider = screen.getByRole('slider', {
      name: /Target on-time probability/,
    })
    fireEvent.change(slider, { target: { value: '90' } })
    expect(screen.getByText('Day 36 from run start')).toBeVisible()

    const chart = screen.getByRole('region', { name: 'Lead-time distribution' })
    fireEvent.click(
      within(chart).getByRole('button', { name: 'Show data table' }),
    )
    expect(
      within(chart).getByRole('table', {
        name: 'Lead-time distribution data',
      }),
    ).toBeVisible()
  })

  it('sorts through real header buttons and sets aria-sort', async () => {
    const results = runResults({
      perOrder: [
        ...runResults().perOrder,
        {
          orderId: 'o_2',
          pOnTime: 0.8,
          expectedDelayDays: 11,
          q: { '50': 7, '90': 12, '95': 14, '99': 20 },
        },
      ],
    })
    server.use(
      http.get('/api/v1/runs/:id/results', () => HttpResponse.json(results)),
    )

    renderAt(`/supply/${FIXTURE_RUN_ID}`)
    const table = await screen.findByRole('table', {
      name: 'Per-order lead-time risk metrics',
    })

    const probabilityHeader = within(table).getByRole('columnheader', {
      name: 'P(on-time)',
    })
    expect(probabilityHeader).toHaveAttribute('aria-sort', 'none')
    fireEvent.click(
      within(probabilityHeader).getByRole('button', { name: 'P(on-time)' }),
    )
    expect(probabilityHeader).toHaveAttribute('aria-sort', 'ascending')

    const firstDataRow = within(table).getAllByRole('row')[1]
    expect(within(firstDataRow as HTMLElement).getByRole('rowheader')).toHaveTextContent(
      'o_2',
    )
  })

  it('states when legacy results do not contain delay means or lead-time bins', async () => {
    server.use(
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(
          runResults({
            perOrder: [
              {
                orderId: 'o_1',
                pOnTime: 0.93,
                q: { '50': 5, '90': 9, '95': 12, '99': 18 },
              },
            ],
            leadTimeHistogram: undefined,
          }),
        ),
      ),
    )

    renderAt(`/supply/${FIXTURE_RUN_ID}`)

    expect(await screen.findByText('Not provided')).toBeVisible()
    expect(
      screen.getByText('Lead-time histogram bins are not available for this run.'),
    ).toBeVisible()
  })
})
