import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import {
  formatCurrency,
  formatCurrencyRange,
  formatPercent,
} from '../../lib/format'
import { useAuthStore } from '../../stores/auth'
import { useLiveRunsStore } from '../../stores/live-runs'
import {
  FIXTURE_RUN_ID,
  OTHER_RUN_ID,
  runResponse,
  runResults,
} from '../../test-fixtures/run-results'
import { server } from '../../test-setup'

vi.mock('../../lib/live-client', () => ({
  liveClient: { start: vi.fn(), stop: vi.fn() },
}))

// jsdom has no canvas 2d context; the charts' data and chrome are exercised
// through the mocked canvas wrapper and the accessible data tables.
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
  useLiveRunsStore.getState().reset()
  server.use(http.get('/api/v1/ready', () => HttpResponse.json(ready)))
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
})

describe('overview page', () => {
  it('renders the KPIs, summary, charts and provenance for a run', async () => {
    const results = runResults()

    server.use(
      http.get('/api/v1/runs/:id', () => HttpResponse.json(runResponse())),
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(results),
      ),
    )

    renderAt(`/overview/${FIXTURE_RUN_ID}`)

    expect(
      await screen.findByRole('heading', { name: 'Executive Overview' }),
    ).toBeVisible()

    // KPI tiles: value, 95% CI where the contract provides one, and a method link.
    expect(await screen.findByTestId('kpi-var95')).toHaveTextContent(
      formatCurrency(results.kpis.var95),
    )
    expect(screen.getByTestId('kpi-var99')).toHaveTextContent(
      formatCurrency(results.kpis.var99),
    )
    expect(screen.getByTestId('kpi-var99-interval')).toHaveTextContent(
      formatCurrencyRange(...results.kpis.ci95.var99),
    )
    expect(screen.getByTestId('kpi-cvar95')).toHaveTextContent(
      formatCurrency(results.kpis.cvar95),
    )
    expect(screen.getByTestId('kpi-p-miss')).toHaveTextContent(
      formatPercent(results.kpis.pMiss),
    )
    expect(
      screen.getByRole('link', { name: /VaR 95%: \$1,150,000/ }),
    ).toHaveAttribute('href', '/methods#var')

    // The generated sentence must agree with the tiles, number for number.
    const summary = screen.getByTestId('overview-summary')
    for (const key of ['var95', 'var99', 'p-miss']) {
      expect(summary).toHaveTextContent(
        screen.getByTestId(`kpi-${key}`).textContent ?? '',
      )
    }
    expect(summary).toHaveTextContent(formatCurrencyRange(...results.kpis.ci95.var99))

    // Charts, axes and sign convention.
    expect(
      screen.getByRole('heading', {
        name: 'Quarterly earnings shortfall distribution',
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'CVaR99 contribution by module' }),
    ).toBeVisible()
    expect(
      screen.getAllByText('Earnings shortfall (USD per quarter)').length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText('CVaR99 contribution (USD per quarter)').length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText('Loss is positive; earnings impact is negative.'),
    ).toHaveLength(2)
    expect(screen.getAllByTestId('bar-chart')).toHaveLength(2)
    expect(screen.getByText('10,000 iterations')).toBeVisible()

    // Provenance: snapshot, engine version, seed and assumptions are all traced.
    const provenance = screen.getByRole('region', {
      name: 'Provenance & assumptions',
    })
    expect(
      within(provenance).getByRole('link', { name: results.provenance.snapshotId }),
    ).toHaveAttribute(
      'href',
      `/methods?runId=${results._id}#snapshot`,
    )
    expect(
      within(provenance).getByRole('link', {
        name: results.provenance.engineVersion,
      }),
    ).toHaveAttribute('href', `/methods?runId=${results._id}#engine`)
    expect(
      within(provenance).getByRole('link', { name: results.provenance.seed }),
    ).toHaveAttribute('href', `/methods?runId=${results._id}#seed`)
    for (const assumptionId of results.provenance.assumptionIds) {
      expect(
        within(provenance).getByRole('link', { name: assumptionId }),
      ).toHaveAttribute(
        'href',
        `/methods?runId=${results._id}#assumptions`,
      )
    }
  })

  it('opens the latest template baseline when the URL has no run ID', async () => {
    const listUrls: string[] = []
    const requestedRunIds: string[] = []
    const templateRun = runResponse({
      id: FIXTURE_RUN_ID,
      isTemplate: true,
      createdAt: '2026-10-01T00:00:00.000Z',
    })
    const ownRun = runResponse({
      id: OTHER_RUN_ID,
      isTemplate: false,
      createdAt: '2026-10-20T00:00:00.000Z',
    })

    server.use(
      http.get('/api/v1/runs', ({ request }) => {
        listUrls.push(request.url)
        return HttpResponse.json({
          items: [ownRun, templateRun],
          nextCursor: null,
        })
      }),
      http.get('/api/v1/runs/:id', ({ params }) =>
        HttpResponse.json(runResponse({ id: String(params.id) })),
      ),
      http.get('/api/v1/runs/:id/results', ({ params }) => {
        requestedRunIds.push(String(params.id))
        return HttpResponse.json(runResults({ _id: String(params.id) }))
      }),
    )

    renderAt('/overview')

    expect(await screen.findByTestId('kpi-var95')).toBeVisible()
    expect(requestedRunIds).toEqual([FIXTURE_RUN_ID])

    const listUrl = new URL(listUrls[0] ?? '')
    expect(listUrl.pathname).toBe('/api/v1/runs')
    expect(listUrl.searchParams.get('status')).toBe('completed')
    expect(listUrl.searchParams.get('limit')).toBe('25')
  })

  it('shows an empty state when no completed run exists', async () => {
    server.use(
      http.get('/api/v1/runs', () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
    )

    renderAt('/overview')

    expect(
      await screen.findByRole('heading', {
        name: 'No completed baseline run yet',
      }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open scenarios' })).toHaveAttribute(
      'href',
      '/scenarios',
    )
  })

  it('shows the unavailable state when results cannot be read', async () => {
    server.use(
      http.get('/api/v1/runs/:id', () => HttpResponse.json(runResponse())),
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(
          { error: { code: 'NOT_FOUND', message: 'missing' } },
          { status: 404 },
        ),
      ),
    )

    renderAt(`/overview/${FIXTURE_RUN_ID}`)

    expect(
      await screen.findByRole('heading', {
        name: /This item isn't available/,
      }),
    ).toBeVisible()
  })

  it('reports a failed load and retries on demand', async () => {
    let attempts = 0

    server.use(
      http.get('/api/v1/runs/:id', () => HttpResponse.json(runResponse())),
      http.get('/api/v1/runs/:id/results', () => {
        attempts += 1
        return attempts === 1
          ? HttpResponse.json(
              { error: { code: 'INTERNAL', message: 'boom' } },
              { status: 500 },
            )
          : HttpResponse.json(runResults())
      }),
    )

    renderAt(`/overview/${FIXTURE_RUN_ID}`)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByTestId('kpi-var95')).toBeVisible()
    expect(attempts).toBe(2)
  })

  it('does not request results for a run that has not finished', async () => {
    const requestedResults: string[] = []

    server.use(
      http.get('/api/v1/runs/:id', () =>
        HttpResponse.json(runResponse({ status: 'running' })),
      ),
      // Registered only to prove the page never calls it for a running run.
      http.get('/api/v1/runs/:id/results', ({ params }) => {
        requestedResults.push(String(params.id))
        return HttpResponse.json(runResults())
      }),
    )

    renderAt(`/overview/${FIXTURE_RUN_ID}`)

    expect(
      await screen.findByRole('heading', {
        name: "This run hasn't finished yet",
      }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open run monitor' })).toHaveAttribute(
      'href',
      `/runs/${FIXTURE_RUN_ID}/monitor`,
    )
    await waitFor(() => expect(requestedResults).toEqual([]))
  })
})
