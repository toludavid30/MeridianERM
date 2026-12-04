import { useLiveRunsStore } from '../stores/live-runs'

export const RECONNECTING_MESSAGE =
  'Live connection lost. Reconnecting; progress may be delayed.'

export function ConnectionBanner() {
  const connection = useLiveRunsStore((state) => state.connection)
  if (connection !== 'reconnecting') return null

  return (
    <div
      role="status"
      className="border-l-4 border-[var(--color-status-warning)] bg-[var(--color-orange-subtle)] px-4 py-3 text-sm font-medium text-[var(--color-dark-slate)]"
    >
      {RECONNECTING_MESSAGE}
    </div>
  )
}
