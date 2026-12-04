import { cleanup, render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { server } from './test-setup'
import App from './App'

afterEach(() => cleanup())

describe('app setup', () => {
  it('renders the shell and the landing route', async () => {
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
    )

    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /Map every threat/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('navigation', { name: 'Primary' }),
    ).toBeInTheDocument()
  })
})
