import { useEffect } from 'react'
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom'
import { ConnectionBanner } from '../components/ConnectionBanner'
import { DegradedBanner } from '../components/DegradedBanner'
import { liveClient } from '../lib/live-client'
import { useAuthStore } from '../stores/auth'

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview' },
  { to: '/scenarios', label: 'Scenarios' },
  { to: '/compare', label: 'Compare' },
  { to: '/methods', label: 'Methods' },
] as const

export function AppShell() {
  const token = useAuthStore((state) => state.token)
  const isLanding = useMatch('/') !== null

  useEffect(() => {
    if (!token) return
    liveClient.start()
    return () => liveClient.stop()
  }, [token])

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-flash-white)] text-[var(--color-dark-slate)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[var(--color-surface-pure)] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
      >
        Skip to content
      </a>

      <header
        className={`z-30 bg-[var(--color-dark-slate)] text-[var(--color-flash-white)] ${
          isLanding
            ? 'sticky top-0 border-b border-[color-mix(in_srgb,var(--color-flash-white)_12%,transparent)]'
            : ''
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            Meridian ERM
          </Link>
          <nav aria-label="Primary" className="flex flex-wrap gap-1 text-sm">
            {isLanding ? (
              <>
                <a
                  href="#platform"
                  className="rounded px-2 py-1.5 font-medium transition-colors hover:bg-[var(--color-dark-slate-hover)] sm:px-3"
                >
                  Platform
                </a>
                <a
                  href="#workflow"
                  className="rounded px-2 py-1.5 font-medium transition-colors hover:bg-[var(--color-dark-slate-hover)] sm:px-3"
                >
                  How it works
                </a>
                <Link
                  to="/methods"
                  className="rounded px-2 py-1.5 font-medium transition-colors hover:bg-[var(--color-dark-slate-hover)] sm:px-3"
                >
                  Data &amp; Methods
                </Link>
                <Link
                  to="/login"
                  className="rounded px-2 py-1.5 font-medium transition-colors hover:bg-[var(--color-dark-slate-hover)] sm:px-3"
                >
                  Sign in
                </Link>
                <a
                  href="#demo"
                  className="rounded bg-[var(--color-orange)] px-3 py-1.5 font-semibold text-white transition-colors hover:bg-[var(--color-orange-hover)]"
                >
                  Open demo
                </a>
              </>
            ) : (
              NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }: { isActive: boolean }) =>
                    `rounded px-3 py-1.5 font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--color-orange)] text-[var(--color-surface-pure)]'
                        : 'text-[var(--color-flash-white)] hover:bg-[var(--color-dark-slate-hover)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))
            )}
          </nav>
        </div>
      </header>

      <DegradedBanner />
      <ConnectionBanner />

      <main
        id="main"
        className={
          isLanding
            ? 'flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6'
        }
      >
        <Outlet />
      </main>
    </div>
  )
}
