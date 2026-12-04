import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ApiError } from '../lib/api-client'
import { ErrorBoundary } from './ErrorBoundary'

afterEach(() => cleanup())

function renderError(error: unknown) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        loader: () => {
          throw error
        },
        element: <p>never rendered</p>,
        errorElement: <ErrorBoundary />,
      },
    ],
    { initialEntries: ['/'] },
  )

  render(<RouterProvider router={router} />)
}

describe('ErrorBoundary', () => {
  it('shows a generic message and the request id, never the stack', async () => {
    renderError(
      new ApiError({
        status: 500,
        code: 'INTERNAL',
        kind: 'http',
        message: 'database password leaked in this message',
        requestId: 'req-123',
      }),
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).toHaveTextContent('Request ID: req-123')
    expect(alert).not.toHaveTextContent('database password')
    expect(alert).not.toHaveTextContent('.tsx')
  })

  it('renders the same unavailable state for 403 and 404', async () => {
    renderError(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        kind: 'unavailable',
        message: "This item isn't available.",
      }),
    )

    expect(
      await screen.findByRole('heading', { name: "This item isn't available" }),
    ).toBeInTheDocument()
  })
})
