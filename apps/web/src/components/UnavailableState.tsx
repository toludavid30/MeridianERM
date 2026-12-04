import { Link } from 'react-router-dom'

// Used for both 403 and 404 so the UI never reveals whether an item exists.
export function UnavailableState() {
  return (
    <section className="mx-auto max-w-lg space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-6 shadow-[var(--shadow-card)]">
      <h1 className="text-xl font-semibold">This item isn&apos;t available</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        It may have been removed, or you may not have access to it.
      </p>
      <Link
        to="/"
        className="inline-block text-sm font-semibold text-[var(--color-orange)] underline"
      >
        Back to Meridian
      </Link>
    </section>
  )
}
