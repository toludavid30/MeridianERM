import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { UnavailableState } from '../components/UnavailableState'
import { ApiError } from '../lib/api-client'

function requestIdOf(error: unknown): string | null {
  if (error instanceof ApiError) return error.requestId ?? null

  if (typeof error === 'object' && error !== null && 'requestId' in error) {
    const value: unknown = error.requestId
    if (typeof value === 'string' && value.length > 0) return value
  }

  return null
}

export function ErrorBoundary() {
  const error = useRouteError()

  // 403 and 404 intentionally share one state (IDOR-5).
  if (error instanceof ApiError && error.kind === 'unavailable') {
    return <UnavailableState />
  }
  if (
    isRouteErrorResponse(error) &&
    (error.status === 403 || error.status === 404)
  ) {
    return <UnavailableState />
  }

  const requestId = requestIdOf(error)

  return (
    <section
      role="alert"
      className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]"
    >
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        Please try again. If the problem continues, share the reference below
        with support.
      </p>
      {requestId ? (
        <p className="font-mono text-xs text-[var(--color-dark-slate-light)]">
          Request ID: {requestId}
        </p>
      ) : null}
      <Link
        to="/"
        className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
      >
        Back to Meridian
      </Link>
    </section>
  )
}
