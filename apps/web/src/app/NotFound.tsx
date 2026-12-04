import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-[var(--color-dark-slate-light)]">
        The page you requested doesn&apos;t exist.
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
