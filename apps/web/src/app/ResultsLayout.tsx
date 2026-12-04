import { Outlet } from 'react-router-dom'
import { LimitationsBanner } from '../components/LimitationsBanner'

/**
 * The only wrapper allowed for results screens. The limitations banner is
 * rendered unconditionally and has no dismiss control (FR-UI-06).
 */
export function ResultsLayout() {
  return (
    <div className="space-y-6">
      <Outlet />
      <LimitationsBanner />
    </div>
  )
}
