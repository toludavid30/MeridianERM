/**
 * Marks a value as coming from the assumption registry rather than from data
 * (rules.md §2, FR-DATA-07). The registry ID is exposed as the accessible name
 * so the badge is traceable without relying on the color alone.
 */
export function AssumptionBadge({ assumptionId }: { assumptionId: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full bg-[var(--color-orange-subtle)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--color-orange)] uppercase"
      aria-label={`Assumption: ${assumptionId}`}
      title={`Assumption registry ID: ${assumptionId}`}
    >
      Assumption
    </span>
  )
}
