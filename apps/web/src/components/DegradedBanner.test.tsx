import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { queryKeys } from '../lib/query-keys'
import {
  ENGINE_OFFLINE_MESSAGE,
  READY_POLL_INTERVAL_MS,
  UNREACHABLE_MESSAGE,
  useCanRun,
  useReady,
} from '../lib/ready'
import { server } from '../test-setup'
import { DegradedBanner } from './DegradedBanner'

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

function RunControl() {
  const canRun = useCanRun()
  const { reason } = useReady()

  return (
    <div>
      <button type="button" disabled={!canRun}>
        Run simulation
      </button>
      {reason ? <p>{reason}</p> : null}
    </div>
  )
}

function renderDegradedUi() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  render(
    <QueryClientProvider client={client}>
      <DegradedBanner />
      <RunControl />
    </QueryClientProvider>,
  )

  return client
}

afterEach(() => cleanup())

describe('DegradedBanner', () => {
  it('shows the engine-offline notice and disables Run', async () => {
    server.use(
      http.get('/api/v1/ready', () =>
        HttpResponse.json({ ...ready, engineOnline: false }),
      ),
    )
    const client = renderDegradedUi()

    expect(await screen.findByRole('status')).toHaveTextContent(
      ENGINE_OFFLINE_MESSAGE,
    )
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled()

    const query = client.getQueryCache().find({ queryKey: queryKeys.ready() })
    const options = query?.observers[0]?.options
    expect(options?.refetchInterval).toBe(READY_POLL_INTERVAL_MS)
    expect(options?.refetchIntervalInBackground).toBe(false)
  })

  it('removes the notice and enables Run after the engine recovers', async () => {
    let engineOnline = false
    server.use(
      http.get('/api/v1/ready', () =>
        HttpResponse.json({ ...ready, engineOnline }),
      ),
    )
    const client = renderDegradedUi()

    await screen.findByRole('status')
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled()

    engineOnline = true
    await act(async () => {
      await client.refetchQueries({ queryKey: queryKeys.ready() })
    })

    await waitFor(() =>
      expect(screen.queryByRole('status')).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled()
  })

  it('shows a distinct unreachable notice when /ready fails', async () => {
    server.use(
      http.get('/api/v1/ready', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL', message: 'Internal error.' } },
          { status: 500 },
        ),
      ),
    )
    renderDegradedUi()

    const banner = await screen.findByRole('status')
    expect(banner).toHaveTextContent(UNREACHABLE_MESSAGE)
    expect(banner).not.toHaveTextContent(ENGINE_OFFLINE_MESSAGE)
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeDisabled()
  })

  it('renders no notice and enables Run when the engine is online', async () => {
    server.use(http.get('/api/v1/ready', () => HttpResponse.json(ready)))
    renderDegradedUi()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Run simulation' })).toBeEnabled(),
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
