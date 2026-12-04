import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { ENGINE_OFFLINE_MESSAGE } from '../../lib/ready'
import { SESSION_STORAGE_KEY, useAuthStore } from '../../stores/auth'
import { useLiveRunsStore } from '../../stores/live-runs'
import { server } from '../../test-setup'

vi.mock('../../lib/live-client', () => ({
  liveClient: { start: vi.fn(), stop: vi.fn() },
}))

const RUN_ID = 'r_01ARZ3NDEKTSV4RRFFQ69G5FAV'
const DEMO_USER = { id: 'demo-1', email: 'demo@meridian.test', role: 'demo' as const }

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

const demoSession = { token: 'demo-token', user: DEMO_USER }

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
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
  server.use(http.get('/api/v1/ready', () => HttpResponse.json(ready)))
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  useLiveRunsStore.getState().reset()
})

describe('landing page', () => {
  it('explains the connected risk platform and presents the demo path', async () => {
    renderAt('/')

    const hero = screen.getByRole('heading', { level: 1 })
    expect(hero).toHaveTextContent('Map every threat.')
    expect(hero).toHaveTextContent('Quantify the impact.')
    expect(hero).toHaveTextContent('Master it first.')

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'A supply delay rarely stays a supply problem.',
      }),
    ).toBeVisible()

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'A risk number is only as useful as its trail.',
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('figure', {
        name: /One illustrative risk chain—not a live result/,
      }),
    ).toBeVisible()
    expect(screen.getByText('Follow disruption to the order')).toBeVisible()
    expect(screen.getByText('Bring operating stress into view')).toBeVisible()
    expect(screen.getByText('Measure the combined tail')).toBeVisible()
    expect(
      screen.getByText('Illustrative company; outputs are model estimates, not advice.'),
    ).toBeVisible()
    expect(screen.queryByText('Vulnerabilities')).not.toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Data & Methods' })).toHaveAttribute(
      'href',
      '/methods',
    )
    expect(screen.getByRole('link', { name: 'Platform' })).toHaveAttribute(
      'href',
      '#platform',
    )
    expect(screen.getByRole('link', { name: 'How it works' })).toHaveAttribute(
      'href',
      '#workflow',
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login',
    )
    expect(screen.queryByRole('link', { name: 'Overview' })).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Open live demo' }),
    ).toBeEnabled()
  })

  it('stores the demo token and opens the template baseline Overview', async () => {
    server.use(
      http.post('/api/v1/auth/judge-demo', () =>
        HttpResponse.json({ ...demoSession, templateBaselineRunId: RUN_ID }),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/overview/${RUN_ID}`),
    )
    expect(useAuthStore.getState().token).toBe('demo-token')
    expect(JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) ?? '{}')).toEqual(
      demoSession,
    )
    expect(
      await screen.findByRole('heading', { name: 'Executive Overview' }),
    ).toBeInTheDocument()
  })

  it('disables the demo button while the request is pending', async () => {
    let release: (() => void) | undefined
    server.use(
      http.post('/api/v1/auth/judge-demo', async () => {
        await new Promise<void>((resolve) => {
          release = resolve
        })
        return HttpResponse.json({
          ...demoSession,
          templateBaselineRunId: RUN_ID,
        })
      }),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    expect(
      screen.getByRole('button', { name: 'Opening live demo…' }),
    ).toBeDisabled()

    await waitFor(() => expect(release).toBeTypeOf('function'))
    release?.()

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/overview/${RUN_ID}`),
    )
  })

  it('shows the API message and re-enables the button when the demo fails', async () => {
    server.use(
      http.post('/api/v1/auth/judge-demo', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL', message: 'demo provisioning failed' } },
          { status: 500 },
        ),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    )
    expect(useAuthStore.getState().token).toBeNull()
    expect(router.state.location.pathname).toBe('/')
    expect(
      screen.getByRole('button', { name: 'Open live demo' }),
    ).toBeEnabled()
  })

  it('surfaces the 429 retry-after value', async () => {
    server.use(
      http.post(
        '/api/v1/auth/judge-demo',
        () =>
          HttpResponse.json(
            { error: { code: 'RATE_LIMITED', message: 'slow down' } },
            { status: 429, headers: { 'Retry-After': '30' } },
          ),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Try again in 30 seconds.',
    )
    expect(router.state.location.pathname).toBe('/')
  })

  it('does not guess a run ID when the response omits it', async () => {
    server.use(
      http.post('/api/v1/auth/judge-demo', () =>
        HttpResponse.json(demoSession),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    await waitFor(() => expect(router.state.location.pathname).toBe('/overview'))
    expect(useAuthStore.getState().token).toBe('demo-token')

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(/template baseline run ID/i)
    expect(notice).toHaveTextContent('templateBaselineRunId')
    expect(notice).toHaveTextContent('POST /auth/judge-demo')
  })

  it('rejects a malformed baseline run ID without echoing it', async () => {
    server.use(
      http.post('/api/v1/auth/judge-demo', () =>
        HttpResponse.json({
          ...demoSession,
          templateBaselineRunId: 'r_not-a-valid-run',
        }),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    await user.click(
      await screen.findByRole('button', { name: 'Open live demo' }),
    )

    await waitFor(() => expect(router.state.location.pathname).toBe('/overview'))
    expect(screen.queryByText(/r_not-a-valid-run/)).not.toBeInTheDocument()
  })

  it('still enters the demo when the engine is offline', async () => {
    server.use(
      http.get('/api/v1/ready', () =>
        HttpResponse.json({ ...ready, engineOnline: false }),
      ),
      http.post('/api/v1/auth/judge-demo', () =>
        HttpResponse.json({ ...demoSession, templateBaselineRunId: RUN_ID }),
      ),
    )
    const router = renderAt('/')
    const user = userEvent.setup()

    expect(await screen.findByText(ENGINE_OFFLINE_MESSAGE)).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Open live demo' }),
    ).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Open live demo' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/overview/${RUN_ID}`),
    )
    expect(
      await screen.findByRole('heading', { name: 'Executive Overview' }),
    ).toBeInTheDocument()
  })
})
