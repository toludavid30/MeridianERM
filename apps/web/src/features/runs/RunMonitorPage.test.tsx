import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { queryKeys } from '../../lib/query-keys'
import { useAuthStore } from '../../stores/auth'
import { server } from '../../test-setup'
import { FIXTURE_RUN_ID, runResponse, runResults } from '../../test-fixtures/run-results'
import { routes } from '../../app/routes'

vi.mock('../../lib/live-client', () => ({
  liveClient: {
    start: vi.fn(),
    stop: vi.fn(),
    registerRun: vi.fn(),
    unregisterRun: vi.fn(),
  },
}))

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

  return { client, router }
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
          status: 'running',
          scenarioVersionId: '42',
          isTemplate: false,
        }),
      ),
    ),
  )
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('run monitor', () => {
  it('cancels a run and shows the accepted cancelling status', async () => {
    server.use(
      http.post('/api/v1/runs/:id/cancel', async ({ request, params }) => {
        expect(String(params.id)).toBe(FIXTURE_RUN_ID)
        expect(await request.json()).toEqual({})
        return HttpResponse.json(
          { runId: FIXTURE_RUN_ID, status: 'cancelling' },
          { status: 202 },
        )
      }),
    )

    renderAt(`/runs/${FIXTURE_RUN_ID}/monitor`)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel run' }),
    )

    expect(await screen.findByText(/Cancellation requested/)).toBeVisible()
    expect(screen.getByText('cancelling')).toBeVisible()
  })

  it('handles a 409 cancellation response as an already-finished run', async () => {
    server.use(
      http.post('/api/v1/runs/:id/cancel', () =>
        HttpResponse.json(
          { error: { code: 'CONFLICT', message: 'Run already finished.' } },
          { status: 409 },
        ),
      ),
    )

    renderAt(`/runs/${FIXTURE_RUN_ID}/monitor`)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel run' }),
    )

    expect(await screen.findByText('This run has already finished.')).toBeVisible()
  })

  it('shows a plain failure explanation and keeps the scenario editable', async () => {
    server.use(
      http.get('/api/v1/runs/:id', () =>
        HttpResponse.json(
          runResponse({
            status: 'failed',
            errorCode: 'INVALID_CONFIG',
            scenarioVersionId: '42',
            isTemplate: false,
          }),
        ),
      ),
    )

    renderAt(`/runs/${FIXTURE_RUN_ID}/monitor`)

    expect(
      await screen.findByRole('heading', { name: 'Simulation failed' }),
    ).toBeVisible()
    expect(screen.getByText('Error code: INVALID_CONFIG')).toBeVisible()
    expect(
      screen.getByText(
        'The scenario configuration was rejected. Edit the scenario and try again.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit scenario' })).toHaveAttribute(
      'href',
      '/scenarios/42',
    )
  })

  it('loads results and navigates to the overview after completion', async () => {
    server.use(
      http.get('/api/v1/runs/:id/results', () =>
        HttpResponse.json(runResults()),
      ),
    )
    const { client, router } = renderAt(`/runs/${FIXTURE_RUN_ID}/monitor`)
    await screen.findByRole('heading', { name: 'Run Monitor' })

    await act(async () => {
      client.setQueryData(
        queryKeys.run('user-1', FIXTURE_RUN_ID),
        runResponse({
          status: 'completed',
          scenarioVersionId: '42',
          isTemplate: false,
        }),
      )
    })

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Executive Overview' },
        { timeout: 15_000 },
      ),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe(`/overview/${FIXTURE_RUN_ID}`)
  })
})
