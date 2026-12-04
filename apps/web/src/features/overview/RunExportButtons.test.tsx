import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../../stores/auth'
import { FIXTURE_RUN_ID, runResults } from '../../test-fixtures/run-results'
import { server } from '../../test-setup'
import { RunExportButtons } from './RunExportButtons'

const ready = {
  postgres: true,
  mongo: true,
  amqp: true,
  migrations: true,
  engineOnline: true,
}

function readBlob(blob: Blob): Promise<string> {
  return blob.arrayBuffer().then((buffer) => new TextDecoder().decode(buffer))
}

describe('RunExportButtons', () => {
  const createObjectURLDescriptor = Object.getOwnPropertyDescriptor(
    URL,
    'createObjectURL',
  )
  const revokeObjectURLDescriptor = Object.getOwnPropertyDescriptor(
    URL,
    'revokeObjectURL',
  )
  const blobs: Blob[] = []
  const filenames: string[] = []

  beforeEach(() => {
    blobs.length = 0
    filenames.length = 0
    useAuthStore.getState().setSession({
      token: 'test-token',
      user: { id: 'user-1', email: 'analyst@meridian.test', role: 'analyst' },
    })
    server.use(http.get('/api/v1/ready', () => HttpResponse.json(ready)))

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob)
        return `blob:run-export-${blobs.length}`
      }),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function (this: HTMLAnchorElement) {
        filenames.push(this.download)
      },
    )
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    useAuthStore.getState().reset()
    if (createObjectURLDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', createObjectURLDescriptor)
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
    if (revokeObjectURLDescriptor) {
      Object.defineProperty(URL, 'revokeObjectURL', revokeObjectURLDescriptor)
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })

  it('downloads the server responses for JSON and CSV formats', async () => {
    const summary = Object.fromEntries(
      Object.entries(runResults()).filter(([key]) => key !== 'provenance'),
    )
    const csv = 'run_id,var95\r\nr_01ARZ3NDEKTSV4RRFFQ69G5FAV,1150000\r\n'
    const requestedFormats: string[] = []
    server.use(
      http.get('/api/v1/runs/:id/export', ({ request }) => {
        const format = new URL(request.url).searchParams.get('format') ?? ''
        requestedFormats.push(format)
        return format === 'csv'
          ? HttpResponse.text(csv, {
              headers: { 'Content-Type': 'text/csv' },
            })
          : HttpResponse.json(summary)
      }),
    )

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <RunExportButtons runId={FIXTURE_RUN_ID} />
      </QueryClientProvider>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Export JSON' }))
    await waitFor(() => expect(filenames).toHaveLength(1))
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => expect(filenames).toHaveLength(2))

    expect(requestedFormats).toEqual(['json', 'csv'])
    expect(filenames).toEqual([
      `run-${FIXTURE_RUN_ID}.json`,
      `run-${FIXTURE_RUN_ID}.csv`,
    ])
    expect(blobs).toHaveLength(2)
    const jsonBlob = blobs[0]
    const csvBlob = blobs[1]
    if (!jsonBlob || !csvBlob) throw new Error('Expected both export blobs.')
    expect(JSON.parse(await readBlob(jsonBlob))).toEqual(summary)
    expect(await readBlob(csvBlob)).toBe(csv)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
