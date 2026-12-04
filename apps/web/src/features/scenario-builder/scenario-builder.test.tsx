import { RunSettingsSchema, ScenarioUpdateRequestSchema } from '@meridian/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { useAuthStore } from '../../stores/auth'
import { scenarioResponse } from '../../test-fixtures/scenario'
import { FIXTURE_RUN_ID, runResponse } from '../../test-fixtures/run-results'
import { server } from '../../test-setup'
import { toScenarioFormValues } from './scenario-form-defaults'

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

  return router
}

beforeEach(() => {
  useAuthStore.getState().setSession({
    token: 'test-token',
    user: { id: 'user-1', email: 'analyst@meridian.test', role: 'analyst' },
  })
  server.use(http.get('/api/v1/ready', () => HttpResponse.json(ready)))
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

describe('scenario builder', () => {
  it('shows a field error for an out-of-range copula loading', async () => {
    const scenario = scenarioResponse()
    server.use(
      http.get('/api/v1/scenarios/42', () => HttpResponse.json(scenario)),
    )

    renderAt('/scenarios/42')

    expect(
      await screen.findByRole('heading', { name: 'Baseline 2026' }),
    ).toBeVisible()

    const input = screen.getByLabelText('Supply copula loading')
    await userEvent.clear(input)
    await userEvent.type(input, '0.9')
    await userEvent.tab()

    expect(await screen.findByText('Must be at most 0.8')).toBeVisible()
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })

  it('rejects extra fields the client must never send', () => {
    const body = {
      ...toScenarioFormValues(scenarioResponse()),
      userId: 'user-1',
    }

    expect(ScenarioUpdateRequestSchema.safeParse(body).success).toBe(false)
  })

  it('preserves a 2^63-1 seed as a decimal string through JSON', () => {
    const seed = '9223372036854775807'
    const parsed = RunSettingsSchema.parse({ iterations: 10_000, seed })

    expect(parsed.seed).toBe(seed)
    const roundTripped = JSON.parse(JSON.stringify(parsed)) as {
      seed: string
    }
    expect(roundTripped.seed).toBe(seed)
  })

  it('saves edits as a new version without sending ownership fields', async () => {
    const scenario = scenarioResponse()
    const saved = scenarioResponse({
      version: 4,
      config: {
        ...scenario.config,
        copula: {
          ...scenario.config.copula,
          supply: { value: 0.4, assumptionId: '14' },
        },
      },
    })

    server.use(
      http.get('/api/v1/scenarios/42', () => HttpResponse.json(scenario)),
      http.put('/api/v1/scenarios/42', async ({ request }) => {
        const body = (await request.json()) as {
          config: { copula: { supply: { value: number } } }
        }
        expect(body.config.copula.supply.value).toBe(0.4)
        expect(body).not.toHaveProperty('userId')
        expect(body).not.toHaveProperty('ownerId')
        expect(body).not.toHaveProperty('role')
        expect(body).not.toHaveProperty('isTemplate')
        return HttpResponse.json(saved)
      }),
    )

    renderAt('/scenarios/42')

    const input = await screen.findByLabelText('Supply copula loading')
    await userEvent.clear(input)
    await userEvent.type(input, '0.4')
    await userEvent.click(
      screen.getByRole('button', { name: 'Save as new version' }),
    )

    expect(await screen.findByText('Saved as version 4.')).toBeVisible()
  })

  it('saves expedite and FX hedge mitigation controls in the scenario config', async () => {
    const scenario = scenarioResponse()
    const saved = scenarioResponse({ version: 4 })
    let savedMitigations: unknown

    server.use(
      http.get('/api/v1/scenarios/42', () => HttpResponse.json(scenario)),
      http.put('/api/v1/scenarios/42', async ({ request }) => {
        const body = ScenarioUpdateRequestSchema.parse(await request.json())
        savedMitigations = body.config.mitigations
        return HttpResponse.json(saved)
      }),
    )

    renderAt('/scenarios/42')

    await screen.findByRole('heading', { name: 'Baseline 2026' }, {
      timeout: 15_000,
    })
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'Expedite supplier s_1 for part p_1',
      }),
    )
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'Scenario-wide FX hedge',
      }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Save as new version' }),
    )

    expect(await screen.findByText('Saved as version 4.')).toBeVisible()
    expect(savedMitigations).toEqual([
      { type: 'dual_source', partId: 'p_1' },
      { type: 'expedite', partId: 'p_1', supplierId: 's_1' },
      { type: 'hedge_fx' },
    ])
  })

  it('clones a scenario and opens the clone', async () => {
    const original = scenarioResponse()
    const clone = scenarioResponse({
      id: '43',
      name: 'Baseline 2026 copy',
      version: 1,
    })

    server.use(
      http.get('/api/v1/scenarios', () =>
        HttpResponse.json({ items: [original], nextCursor: null }),
      ),
      http.post('/api/v1/scenarios/42/clone', () =>
        HttpResponse.json(clone),
      ),
      http.get('/api/v1/scenarios/43', () => HttpResponse.json(clone)),
    )

    renderAt('/scenarios')

    expect(await screen.findByText('Baseline 2026')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Clone' }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Clone scenario',
    })
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Clone' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Baseline 2026 copy' }),
    ).toBeVisible()
  })

  it('loads the Port strike preset in one click', async () => {
    const preset = scenarioResponse({
      id: '44',
      name: 'Port strike',
      version: 1,
    })

    server.use(
      http.get('/api/v1/scenarios', () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
      http.post(
        '/api/v1/scenarios/presets/:preset',
        ({ params }) => {
          expect(decodeURIComponent(String(params.preset))).toBe('Port strike')
          return HttpResponse.json(preset)
        },
      ),
      http.get('/api/v1/scenarios/44', () => HttpResponse.json(preset)),
    )

    renderAt('/scenarios')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Port strike' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Port strike' }),
    ).toBeVisible()
  })

  it('creates only one run on a double-click and opens its monitor', async () => {
    let submissions = 0
    server.use(
      http.get('/api/v1/scenarios/42', () =>
        HttpResponse.json(scenarioResponse()),
      ),
      http.post('/api/v1/runs', async ({ request }) => {
        submissions += 1
        expect(await request.json()).toEqual({
          scenarioVersionId: '42',
          iterations: 10_000,
        })
        await new Promise((resolve) => setTimeout(resolve, 50))
        return HttpResponse.json({ runId: FIXTURE_RUN_ID }, { status: 202 })
      }),
      http.get('/api/v1/runs/:id', () =>
        HttpResponse.json(
          runResponse({
            status: 'queued',
            scenarioVersionId: '42',
            isTemplate: false,
          }),
        ),
      ),
    )

    renderAt('/scenarios/42')

    await screen.findByRole('heading', { name: 'Baseline 2026' }, {
      timeout: 15_000,
    })
    const button = await screen.findByRole('button', { name: 'Run simulation' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.dblClick(button)

    expect(
      await screen.findByRole('heading', { name: 'Run Monitor' }),
    ).toBeVisible()
    expect(submissions).toBe(1)
  })

  it.each([
    [429, 'RATE_LIMITED', '8', 'Too many requests. Try again in 8 seconds.'],
    [503, 'QUEUE_FULL', null, 'The simulation queue is full. Please try again later.'],
    [503, 'PUBLISH_FAILED', null, 'The simulation could not be added to the queue. Please try again.'],
    [400, 'SNAPSHOT_NOT_READY', null, 'The data snapshot is not calibrated yet. Please try again when it is ready.'],
    [400, 'INVALID_CONFIG', null, 'The scenario configuration is invalid. Review it and try again.'],
  ])('shows a safe start error for %s %s', async (status, code, retryAfter, message) => {
    server.use(
      http.get('/api/v1/scenarios/42', () =>
        HttpResponse.json(scenarioResponse()),
      ),
      http.post('/api/v1/runs', () =>
        HttpResponse.json(
          { error: { code, message: 'do not display server text' } },
          {
            status,
            headers: retryAfter ? { 'Retry-After': retryAfter } : undefined,
          },
        ),
      ),
    )

    renderAt('/scenarios/42')
    await screen.findByRole('heading', { name: 'Baseline 2026' }, {
      timeout: 15_000,
    })
    const button = await screen.findByRole('button', { name: 'Run simulation' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText('do not display server text')).not.toBeInTheDocument()
  })

  it('hides create controls and disables the builder for the demo role', async () => {
    useAuthStore.getState().setSession({
      token: 'demo-token',
      user: { id: 'demo-1', email: 'demo@meridian.test', role: 'demo' },
    })
    const scenario = scenarioResponse()

    server.use(
      http.get('/api/v1/scenarios', () =>
        HttpResponse.json({ items: [scenario], nextCursor: null }),
      ),
      http.get('/api/v1/scenarios/42', () => HttpResponse.json(scenario)),
    )

    renderAt('/scenarios')

    expect(await screen.findByText('Baseline 2026')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Clone' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Baseline' }),
    ).not.toBeInTheDocument()

    cleanup()
    renderAt('/scenarios/42')

    expect(
      await screen.findByText(
        'Demo accounts have read-only access to scenarios.',
      ),
    ).toBeVisible()
    expect(screen.getByLabelText('Supply copula loading')).toBeDisabled()
  })
})
