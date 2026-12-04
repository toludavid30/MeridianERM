import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { setupServer } from 'msw/node'

// Router transitions and MSW responses are slower than the 1 s default on CI
// and on the vmThreads pool, so async queries get a little more room.
configure({ asyncUtilTimeout: 5_000 })

export const server = setupServer()

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
