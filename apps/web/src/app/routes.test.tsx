import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIMITATIONS_MESSAGE } from '../components/LimitationsBanner'
import { useAuthStore } from '../stores/auth'
import { useLiveRunsStore } from '../stores/live-runs'
import { server } from '../test-setup'
import { runResponse, runResults } from '../test-fixtures/run-results'
import { scenarioResponse } from '../test-fixtures/scenario'
import { routes } from './routes'

vi.mock('../lib/live-client', () => ({
  liveClient: {
    start: vi.fn(),
    stop: vi.fn(),
    registerRun: vi.fn(),
    unregisterRun: vi.fn(),
  },
}))

const RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV'
const RUN_ID_2 = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAW'

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

function renderAt(path: string) {
  if (path.startsWith('/supply/')) {
    server.use(
      http.get('/api/v1/runs/:id', () =>
        HttpResponse.json(runResponse({ status: 'running' })),
      ),
    )
  }
  if (path.startsWith('/energy/') || path.startsWith('/market/')) {
    server.use(
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(runResults()),
      ),
    )
  }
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
  server.use(
    http.get('/api/v1/ready', () => HttpResponse.json(ready)),
    // The Overview is a data screen now; keep the shell smoke tests focused on
    // routing by returning an empty baseline list and an unavailable result set.
    http.get('/api/v1/runs', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('/api/v1/runs/:id', () => HttpResponse.json(runResponse())),
    http.get('/api/v1/runs/:id/results', () =>
      HttpResponse.json(
        { error: { code: 'NOT_FOUND', message: 'missing' } },
        { status: 404 },
      ),
    ),
    http.get('/api/v1/scenarios', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('/api/v1/scenarios/42', () =>
      HttpResponse.json(scenarioResponse()),
    ),
    http.get('/api/v1/data/sources', () => HttpResponse.json({ items: [] })),
    http.get('/api/v1/data/quality', () => HttpResponse.json({ items: [] })),
    http.get('/api/v1/data/calibration', () =>
      HttpResponse.json({
        snapshotId: 'snapshot-1',
        calibrated: true,
        groups: 0,
        fallbackCount: 0,
        version: '1.0',
      }),
    ),
    http.get('/api/v1/assumptions', () => HttpResponse.json({ items: [] })),
    http.get('/api/v1/assumptions/export', () => HttpResponse.json({ items: [] })),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
})

describe('router shell', () => {
  it.each([
    ['/', /Map every threat/],
    ['/overview', 'Executive Overview'],
    [`/overview/${RUN_ID}`, 'Executive Overview'],
    ['/scenarios', 'Scenarios'],
    ['/scenarios/42', 'Baseline 2026'],
    [`/runs/${RUN_ID}/monitor`, 'Run Monitor'],
    [`/supply/${RUN_ID}`, 'Supply Chain'],
    ['/compare', 'Compare'],
    ['/methods', 'Data & Methods'],
    [`/energy/${RUN_ID}`, 'Energy'],
    [`/market/${RUN_ID}`, 'Market'],
  ])('renders %s inside the shell', async (path, heading) => {
    renderAt(path)

    expect(
      await screen.findByRole('navigation', { name: 'Primary' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: heading }, { timeout: 10_000 }),
    ).toBeInTheDocument()
  })

  it('renders the not-found page for unknown paths', async () => {
    renderAt('/does-not-exist')

    expect(
      await screen.findByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})

describe('results routes', () => {
  it.each([
    '/overview',
    `/overview/${RUN_ID}`,
    `/supply/${RUN_ID}`,
    `/energy/${RUN_ID}`,
    `/market/${RUN_ID}`,
    '/methods',
  ])('always renders the limitations banner on %s', async (path) => {
    renderAt(path)

    const banner = await screen.findByRole(
      'note',
      { name: 'Limitations' },
      { timeout: 10_000 },
    )
    expect(banner).toHaveTextContent(LIMITATIONS_MESSAGE)
  })
})

describe('route guards', () => {
  it.each([
    '/overview/r_bad',
    '/overview/r_01arz3ndektsv4rrffq69g5fav',
    '/supply/r_bad',
    '/energy/r_bad',
    '/market/r_bad',
    '/runs/r_bad/monitor',
    '/scenarios/0',
    '/scenarios/abc',
  ])('redirects %s to the landing route', async (path) => {
    const router = renderAt(path)

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(
      await screen.findByRole('heading', { name: /Map every threat/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/evil\.com/)).not.toBeInTheDocument()
  })

  it('accepts a valid compare selection', async () => {
    renderAt(`/compare?ids=${RUN_ID},${RUN_ID_2}`)

    expect(
      await screen.findByRole('heading', { name: 'Compare' }),
    ).toBeInTheDocument()
  })

  it.each(['/compare?ids=//evil.com', `/compare?ids=${RUN_ID},`])(
    'prompts safely for an invalid compare selection at %s',
    async (path) => {
      renderAt(path)

      expect(
        await screen.findByText(
          'The current selection is invalid. Choose runs below to replace it.',
        ),
      ).toBeVisible()
      expect(screen.queryByText(/evil\.com/)).not.toBeInTheDocument()
    },
  )

  it('shows the sign-in form at /login for visitors', async () => {
    useAuthStore.getState().reset()
    const router = renderAt('/login')

    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('sends unauthenticated visitors to the landing route', async () => {
    useAuthStore.getState().reset()
    const router = renderAt('/compare')

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(
      await screen.findByRole('heading', { name: /Map every threat/ }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please sign in to access the page you requested.',
    )
    expect(
      screen.getByRole('link', { name: 'Go to sign in' }),
    ).toHaveAttribute('href', '/login')
  })

  it('uses AlertBox to explain protected-route redirects when the script is available', async () => {
    useAuthStore.getState().reset()
    const renderAlert = vi.fn()
    vi.stubGlobal('alertbox', { render: renderAlert })
    const router = renderAt('/methods')

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await waitFor(() =>
      expect(renderAlert).toHaveBeenCalledWith({
        alertIcon: 'warning',
        title: 'Sign in required',
        message: 'Please sign in to access the page you requested.',
        btnTitle: 'Got it',
        themeColor: '#315762',
        btnColor: '#E9631A',
        border: true,
      }),
    )
    expect(router.state.location.state).toBeNull()
  })
})
