import { Link } from 'react-router-dom'
import { formatCount, formatDateTime } from '../../lib/format'
import type { RunResults } from '../../types'

/**
 * Every number on the Overview is traceable (§11.2): the run's snapshot, engine
 * version, seed and assumption registry are shown here and link to the matching
 * Data & Methods section.
 */
export function ProvenancePanel({ results }: { results: RunResults }) {
  const { provenance, iterations, createdAt } = results
  const methodsLink = (anchor: string) =>
    `/methods?runId=${encodeURIComponent(results._id)}#${anchor}`

  return (
    <section
      aria-labelledby="provenance-title"
      className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-4 shadow-[var(--shadow-card)]"
    >
      <h2
        id="provenance-title"
        className="text-base font-semibold text-[var(--color-dark-slate)]"
      >
        Provenance &amp; assumptions
      </h2>

      <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Snapshot
          </dt>
          <dd className="mt-1">
            <Link
              to={methodsLink('snapshot')}
              className="font-mono break-all text-[var(--color-dark-slate)] underline decoration-[var(--color-orange)] underline-offset-4"
            >
              {provenance.snapshotId}
            </Link>
          </dd>
        </div>

        <div>
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Engine version
          </dt>
          <dd className="mt-1">
            <Link
              to={methodsLink('engine')}
              className="font-mono text-[var(--color-dark-slate)] underline decoration-[var(--color-orange)] underline-offset-4"
            >
              {provenance.engineVersion}
            </Link>
          </dd>
        </div>

        <div>
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Seed
          </dt>
          <dd className="mt-1">
            <Link
              to={methodsLink('seed')}
              className="font-mono break-all text-[var(--color-dark-slate)] underline decoration-[var(--color-orange)] underline-offset-4"
            >
              {provenance.seed}
            </Link>
          </dd>
        </div>

        <div>
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Iterations
          </dt>
          <dd className="mt-1">
            <Link
              to={methodsLink('iterations')}
              className="font-mono text-[var(--color-dark-slate)] underline decoration-[var(--color-orange)] underline-offset-4"
            >
              {formatCount(iterations)}
            </Link>
          </dd>
        </div>

        <div>
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Completed
          </dt>
          <dd className="mt-1 text-[var(--color-dark-slate)]">
            {formatDateTime(createdAt)}
          </dd>
        </div>

        <div className="sm:col-span-2 lg:col-span-1">
          <dt className="text-xs font-semibold tracking-[0.14em] text-[var(--color-dark-slate-light)] uppercase">
            Assumptions
          </dt>
          <dd className="mt-1">
            {provenance.assumptionIds.length === 0 ? (
              <span className="text-[var(--color-dark-slate-light)]">
                None recorded for this run.
              </span>
            ) : (
              <ul className="flex flex-wrap gap-x-3 gap-y-1">
                {provenance.assumptionIds.map((assumptionId) => (
                  <li key={assumptionId}>
                    <Link
                      to={methodsLink('assumptions')}
                      className="font-mono text-[var(--color-dark-slate)] underline decoration-[var(--color-orange)] underline-offset-4"
                    >
                      {assumptionId}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </section>
  )
}
