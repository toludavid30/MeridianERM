import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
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
import { server } from '../../test-setup'

vi.mock('../../lib/live-client', () => ({
  liveClient: { start: vi.fn(), stop: vi.fn() },
}))

vi.mock('react-chartjs-2', async () => {
  const React = await import('react')
  return {
    Chart: () => React.createElement('div', { 'data-testid': 'fit-chart' }),
    Line: () => React.createElement('div', { 'data-testid': 'qq-chart' }),
  }
})

const sourceResponse = {
  items: [
    {
      id: 'source-1',
      name: 'Shipment history',
      status: 'available',
      retrievedAt: '2026-10-30T10:00:00.000Z',
      url: 'javascript:alert(1)',
      license: {
        text: 'Open terms',
        url: 'https://example.test/license',
        retrieved: '2026-10-29T10:00:00.000Z',
      },
    },
    {
      id: 'source-2',
      name: 'Market prices',
      status: 'stale',
      retrievedAt: null,
      url: 'https://example.test/market',
    },
  ],
}

const qualityResponse = {
  items: [
    {
      batchId: 'batch-1',
      stages: [
        { name: 'extract', rowsIn: 100, rowsOut: 100, rejected: {} },
        { name: 'validate', rowsIn: 100, rowsOut: 98, rejected: { invalid_date: 2 } },
        { name: 'clean', rowsIn: 98, rowsOut: 96, rejected: { duplicate: 2 } },
        { name: 'transform', rowsIn: 96, rowsOut: 96, rejected: {} },
        { name: 'load', rowsIn: 96, rowsOut: 96, rejected: {} },
      ],
      before: { leadTime: { mean: 8, std: 3, p99: 19 } },
      after: { leadTime: { mean: 7.5, std: 2.5, p99: 17 } },
    },
  ],
}

const calibrationResponse = {
  snapshotId: 'snapshot-2026-10',
  calibrated: true,
  groups: 1,
  fallbackCount: 0,
  version: '1.0',
  fitGroups: [
    {
      group: { mode: 'Ground', region: 'Western Europe' },
      n: 200,
      best: { dist: 'lognormal', aic: 18234.1, ks: 0.018 },
      histogram: { edges: [0, 5, 10], density: [0.1, 0.2] },
      fittedPdf: [0.11, 0.19],
      qqPlot: {
        theoretical: [1, 2, 3],
        empirical: [1.1, 2.1, 2.9],
      },
      holdout: { p90Coverage: 0.91, n: 824 },
    },
  ],
  validation: {
    coverage: { p90Coverage: 0.91, observations: 824, status: 'pass' },
    backtest: { exceptions: 4, observations: 100, pValue: 0.2, status: 'pass' },
    convergence: { batches: 100, var99StdErr: 12000, status: 'pass' },
    reproducibility: { checked: true, identical: false, status: 'fail' },
  },
}

const assumptionsResponse = {
  items: [
    {
      id: 'assumption-1',
      key: 'disruptionProbability',
      value: 0.15,
      unit: 'probability',
      source: '<b>Expert estimate</b>',
      rationale: '<img src=x onerror=alert(1)>',
      updatedAt: '2026-10-30T10:00:00.000Z',
    },
  ],
}

function renderAt(path = '/methods') {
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
    http.get('/api/v1/ready', () =>
      HttpResponse.json({
        postgres: true,
        mongo: true,
        amqp: true,
        migrations: true,
        engineOnline: true,
      }),
    ),
    http.get('/api/v1/data/sources', () => HttpResponse.json(sourceResponse)),
    http.get('/api/v1/data/quality', () => HttpResponse.json(qualityResponse)),
    http.get('/api/v1/data/calibration', () =>
      HttpResponse.json(calibrationResponse),
    ),
    http.get('/api/v1/assumptions', () =>
      HttpResponse.json(assumptionsResponse),
    ),
    http.get('/api/v1/assumptions/export', () =>
      HttpResponse.json(assumptionsResponse),
    ),
    http.get('/api/v1/runs', () =>
      HttpResponse.json({
        items: [runResponse({ id: FIXTURE_RUN_ID })],
        nextCursor: null,
      }),
    ),
    http.get('/api/v1/runs/:id', () =>
      HttpResponse.json(runResponse({ scenarioVersionId: 'scenario-version-7' })),
    ),
    http.get('/api/v1/runs/:id/results', () =>
      HttpResponse.json(runResults()),
    ),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  vi.restoreAllMocks()
})

describe('MethodsPage', () => {
  it('renders sources, quality, calibration, assumptions, validation and run lineage', async () => {
    renderAt()

    expect(await screen.findByRole('heading', { name: 'Data & Methods' })).toBeVisible()
    expect(await screen.findByText('invalid_date: 2')).toBeVisible()
    expect(await screen.findByText('Lead-time P90 coverage')).toBeVisible()
    expect(await screen.findByText('disruptionProbability')).toBeVisible()
    expect(await screen.findByText('scenario-version-7')).toBeVisible()
    expect(screen.getByText('Mean before')).toBeVisible()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    const lineage = screen.getByRole('region', { name: 'Run lineage' })
    expect(within(lineage).getByText('scenario-version-7')).toBeVisible()
    expect(within(lineage).getByText('snapshot-2026-10')).toBeVisible()
    expect(within(lineage).getByText('0.9.3')).toBeVisible()
    expect(within(lineage).getByText('42')).toBeVisible()
    expect(screen.getByRole('heading', { name: /Lead-time fit:/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: /QQ plot:/ })).toBeVisible()
    expect(screen.getByText(/GBM and lognormal tails/)).toBeVisible()
    expect(screen.getByRole('note', { name: 'Limitations' })).toBeVisible()
  })

  it('renders a javascript source URL as plain text and only links HTTPS URLs', async () => {
    renderAt()

    const unsafeUrl = await screen.findByText('javascript:alert(1)')
    expect(unsafeUrl.closest('a')).toBeNull()
    const safeSource = screen.getByRole('link', {
      name: 'https://example.test/market',
    })
    expect(safeSource).toHaveAttribute('rel', 'noopener noreferrer')
    expect(safeSource).toHaveAttribute('target', '_blank')
  })

  it('downloads the assumptions returned by the API export endpoint', async () => {
    let exportCalls = 0
    server.use(
      http.get('/api/v1/assumptions/export', () => {
        exportCalls += 1
        return HttpResponse.json(assumptionsResponse)
      }),
    )
    const createObjectURL = vi.fn((blob: Blob) => {
      expect(blob).toBeInstanceOf(Blob)
      return 'blob:assumptions-test'
    })
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    })
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)

    renderAt()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Export assumptions JSON' }),
    )

    await waitFor(() => {
      expect(exportCalls).toBe(1)
      expect(createObjectURL).toHaveBeenCalledOnce()
    })
    expect(createObjectURL.mock.calls[0]?.[0]).toBeInstanceOf(Blob)
    expect(anchorClick).toHaveBeenCalledOnce()
  })
})
