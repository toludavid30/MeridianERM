export const LIMITATIONS_MESSAGE =
  'Illustrative company; outputs are model estimates, not advice'

export function LimitationsBanner() {
  return (
    <aside
      role="note"
      aria-label="Limitations"
      className="rounded-md border border-l-4 border-[var(--color-orange)] bg-[var(--color-orange-subtle)] px-4 py-3 text-sm font-medium text-[var(--color-dark-slate)]"
    >
      {LIMITATIONS_MESSAGE}
    </aside>
  )
}
