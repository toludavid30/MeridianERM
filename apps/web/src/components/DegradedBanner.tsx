import {
  ENGINE_OFFLINE_MESSAGE,
  UNREACHABLE_MESSAGE,
  useReady,
} from '../lib/ready'

export function DegradedBanner() {
  const { status } = useReady()
  if (status !== 'engine-offline' && status !== 'unreachable') return null

  return (
    <div
      role="status"
      className="border-l-4 border-[var(--color-orange)] bg-[var(--color-orange-subtle)] px-4 py-3 text-sm font-medium text-[var(--color-dark-slate)]"
    >
      {status === 'engine-offline' ? ENGINE_OFFLINE_MESSAGE : UNREACHABLE_MESSAGE}
    </div>
  )
}
