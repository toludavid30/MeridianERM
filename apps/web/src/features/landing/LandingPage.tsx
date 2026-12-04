import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { DemoEntry } from './DemoEntry'
import {
  IsometricField,
  RiskCascadeDiagram,
  WireframeSphere,
} from './LandingVisuals'
import './landing.css'
import { useHeroExitProgress } from './use-hero-exit'
import { prefersReducedMotion } from '../../lib/motion'

const RISK_DOMAINS = [
  {
    code: '01',
    label: 'SUPPLY CHAIN',
    title: 'Follow disruption to the order',
    description:
      'Use calibrated lead-time risk to understand on-time probability, delay and release windows across supplier legs.',
  },
  {
    code: '02',
    label: 'ENERGY & GRID',
    title: 'Bring operating stress into view',
    description:
      'Connect net-load stress and quarterly energy-cost distributions to the same earnings picture.',
  },
  {
    code: '03',
    label: 'MARKETS & EARNINGS',
    title: 'Measure the combined tail',
    description:
      'Link copper, FX and treasury-factor moves to earnings impact, VaR, CVaR and the chance of a miss.',
  },
] as const

const WORKFLOW_STEPS = [
  {
    code: '01',
    title: 'Ingest with a paper trail',
    description:
      'Keep source, license, retrieval and data-quality details visible instead of hiding the cleaning work.',
  },
  {
    code: '02',
    title: 'Calibrate and validate',
    description:
      'Fit lead-time distributions, review market correlation and inspect hold-out and backtest results.',
  },
  {
    code: '03',
    title: 'Stress the connected system',
    description:
      'Run seeded, correlated scenarios and follow live progress as shared stress moves across modules.',
  },
  {
    code: '04',
    title: 'Compare before acting',
    description:
      'Test scenario changes, inspect risk contributions and trace each result to its inputs.',
  },
] as const

const DECISION_PILLARS = [
  {
    label: 'REPRODUCIBLE',
    title: 'Replay the same question',
    description:
      'Each completed run carries its seed, snapshot, scenario version and engine version.',
  },
  {
    label: 'COMPARABLE',
    title: 'See what changed',
    description:
      'Compare completed scenarios using aligned runs—not isolated dashboards or raw samples.',
  },
  {
    label: 'TRACEABLE',
    title: 'Inspect the assumptions',
    description:
      'Follow the result back through its data sources, calibration and assumption registry.',
  },
] as const

function isAuthRequiredNavigationState(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'authRequired' in state &&
    state.authRequired === true
  )
}

export function LandingPage() {
  const pageRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const alertLocationKey = useRef<string | null>(null)
  const [showAuthRequiredFallback, setShowAuthRequiredFallback] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useHeroExitProgress(heroRef)

  useEffect(() => {
    if (
      !isAuthRequiredNavigationState(location.state) ||
      alertLocationKey.current === location.key
    ) {
      return
    }

    alertLocationKey.current = location.key
    if (window.alertbox) {
      window.alertbox.render({
        alertIcon: 'warning',
        title: 'Sign in required',
        message: 'Please sign in to access the page you requested.',
        btnTitle: 'Got it',
        themeColor: '#315762',
        btnColor: '#E9631A',
        border: true,
      })
    } else {
      setShowAuthRequiredFallback(true)
    }

    navigate('/', { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    const root = pageRef.current
    if (!root) return

    const elements = Array.from(
      root.querySelectorAll<HTMLElement>('[data-reveal]'),
    )
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      elements.forEach((element) => element.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' },
    )
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={pageRef}
      className="overflow-hidden bg-[var(--color-dark-slate)] text-[var(--color-flash-white)]"
    >
      {showAuthRequiredFallback ? (
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-[var(--color-orange)]/70 bg-[var(--color-dark-slate)] p-4 shadow-[var(--shadow-panel)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold">Sign in required</p>
              <p className="mt-1 text-sm text-[var(--color-flash-white)]/75">
                Please sign in to access the page you requested.
              </p>
            </div>
            <Link
              to="/login"
              className="inline-flex w-fit items-center justify-center rounded-md bg-[var(--color-orange)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-orange-hover)]"
            >
              Go to sign in
            </Link>
          </div>
        </div>
      ) : null}

      <section
        ref={heroRef}
        aria-labelledby="hero-title"
        className="relative isolate flex min-h-[calc(100svh-3.5rem)] items-center overflow-hidden"
      >
        <WireframeSphere />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-20 text-center sm:px-6 lg:py-24">
          <p
            data-reveal
            className="landing-reveal font-mono text-xs font-semibold tracking-[0.3em] text-[var(--color-orange)] uppercase"
          >
            CONNECTED ENTERPRISE RISK / MERIDIAN ERM
          </p>

          <h1
            id="hero-title"
            data-reveal
            className="landing-reveal mx-auto mt-7 max-w-5xl text-[clamp(2.7rem,8vw,6.6rem)] leading-[0.93] font-black tracking-[-0.05em]"
          >
            <span className="block">Map every threat.</span>
            <span className="block">Quantify the impact.</span>
            <span className="block text-[var(--color-orange)]">
              Master it first.
            </span>
          </h1>

          <p
            data-reveal
            className="landing-reveal mx-auto mt-7 max-w-3xl text-base leading-relaxed text-[var(--color-flash-white)]/80 sm:text-lg"
          >
            See how supply disruption, energy stress and market moves can
            converge on quarterly earnings—then explore the assumptions behind
            every result.
          </p>

          <div
            id="demo"
            data-reveal
            className="landing-reveal scroll-mt-24"
          >
            <DemoEntry />
          </div>

          <a
            href="#platform"
            className="mt-5 inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-[var(--color-flash-white)]/85 underline decoration-[var(--color-orange)] decoration-2 underline-offset-4 transition-colors hover:text-[var(--color-flash-white)]"
          >
            Explore the risk chain
            <span aria-hidden="true">↓</span>
          </a>

          <div
            data-reveal
            className="landing-reveal mx-auto mt-12 flex max-w-3xl flex-wrap justify-center gap-x-5 gap-y-2 border-t border-[color-mix(in_srgb,var(--color-flash-white)_18%,transparent)] pt-5 font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-[var(--color-flash-white)]/65"
          >
            <span>SUPPLY CHAIN</span>
            <span aria-hidden="true" className="text-[var(--color-orange)]">
              /
            </span>
            <span>ENERGY</span>
            <span aria-hidden="true" className="text-[var(--color-orange)]">
              /
            </span>
            <span>MARKETS</span>
            <span aria-hidden="true" className="text-[var(--color-orange)]">
              /
            </span>
            <span>QUARTERLY EARNINGS</span>
          </div>
        </div>
      </section>

      <section
        id="platform"
        aria-labelledby="platform-title"
        className="relative isolate overflow-hidden border-t border-[color-mix(in_srgb,var(--color-flash-white)_12%,transparent)] bg-[var(--color-dark-slate)]"
      >
        <div aria-hidden="true" className="absolute inset-0 opacity-50">
          <IsometricField />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div data-reveal className="landing-reveal max-w-3xl">
            <p className="font-mono text-xs font-semibold tracking-[0.25em] text-[var(--color-orange)] uppercase">
              01 / THE CONNECTED RISK PICTURE
            </p>
            <h2
              id="platform-title"
              className="mt-4 text-[clamp(2rem,5vw,4rem)] leading-[1.02] font-black tracking-[-0.04em]"
            >
              A supply delay rarely stays a supply problem.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--color-flash-white)]/75">
              Meridian brings operational and financial uncertainty into one
              quarterly view. A shared stress factor connects the modules so
              risk is not treated as three unrelated dashboards.
            </p>
          </div>

          <div data-reveal className="landing-reveal mt-10">
            <RiskCascadeDiagram />
          </div>

          <div className="landing-stagger mt-12 grid gap-4 md:grid-cols-3">
            {RISK_DOMAINS.map((domain) => (
              <article
                key={domain.code}
                data-reveal
                className="landing-reveal landing-card rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-5 text-[var(--color-dark-slate)] shadow-[var(--shadow-card)] sm:p-6"
              >
                <p className="font-mono text-xs font-bold tracking-[0.2em] text-[var(--color-orange)]">
                  {domain.code} / {domain.label}
                </p>
                <h3 className="mt-4 text-xl font-bold tracking-tight">
                  {domain.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-dark-slate-light)]">
                  {domain.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="workflow"
        aria-labelledby="workflow-title"
        className="bg-[var(--color-flash-white)] text-[var(--color-dark-slate)]"
      >
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div data-reveal className="landing-reveal max-w-3xl">
            <p className="font-mono text-xs font-semibold tracking-[0.25em] text-[var(--color-orange)] uppercase">
              02 / FROM EVIDENCE TO DECISION
            </p>
            <h2
              id="workflow-title"
              className="mt-4 text-[clamp(2rem,5vw,4rem)] leading-[1.02] font-black tracking-[-0.04em]"
            >
              A risk number is only as useful as its trail.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--color-dark-slate-light)]">
              Follow the same path an analyst uses: understand the data, test the
              model, stress the connected system, and inspect what changed.
            </p>
          </div>

          <ol className="landing-stagger mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => (
              <li
                key={step.code}
                data-reveal
                className="landing-reveal landing-card relative rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-pure)] p-5 shadow-[var(--shadow-card)] sm:p-6"
              >
                <span className="font-mono text-3xl font-semibold tracking-tight text-[var(--color-orange)]">
                  {step.code}
                </span>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-dark-slate-light)]">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>

          <p
            data-reveal
            className="landing-reveal mt-8 border-l-2 border-[var(--color-orange)] pl-4 text-sm leading-relaxed text-[var(--color-dark-slate-light)]"
          >
            Every completed run is tied to its scenario version, data snapshot,
            engine version and seed.
          </p>
        </div>
      </section>

      <section
        id="decisions"
        aria-labelledby="decisions-title"
        className="relative isolate overflow-hidden bg-[var(--color-dark-slate)]"
      >
        <div aria-hidden="true" className="absolute inset-0 opacity-35">
          <IsometricField />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div data-reveal className="landing-reveal max-w-3xl">
            <p className="font-mono text-xs font-semibold tracking-[0.25em] text-[var(--color-orange)] uppercase">
              03 / MAKE UNCERTAINTY INSPECTABLE
            </p>
            <h2
              id="decisions-title"
              className="mt-4 text-[clamp(2rem,5vw,4rem)] leading-[1.02] font-black tracking-[-0.04em]"
            >
              Explain it. Replay it. Change it.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--color-flash-white)]/75">
              Move from a headline risk estimate to the evidence and scenario
              choices underneath it.
            </p>
          </div>

          <div className="landing-stagger mt-12 grid gap-4 md:grid-cols-3">
            {DECISION_PILLARS.map((pillar) => (
              <article
                key={pillar.label}
                data-reveal
                className="landing-reveal landing-card rounded-xl border border-[color-mix(in_srgb,var(--color-flash-white)_18%,transparent)] bg-[var(--color-dark-slate)]/90 p-5 sm:p-6"
              >
                <p className="font-mono text-xs font-bold tracking-[0.2em] text-[var(--color-orange)]">
                  {pillar.label}
                </p>
                <h3 className="mt-4 text-xl font-bold text-[var(--color-flash-white)]">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-flash-white)]/70">
                  {pillar.description}
                </p>
              </article>
            ))}
          </div>

          <div
            data-reveal
            className="landing-reveal mt-12 flex flex-col gap-5 rounded-2xl border border-[var(--color-orange)]/60 bg-[color-mix(in_srgb,var(--color-dark-slate)_86%,black)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"
          >
            <div>
              <p className="font-mono text-xs font-semibold tracking-[0.2em] text-[var(--color-orange)] uppercase">
                START WITH THE SHARED BASELINE
              </p>
              <p className="mt-3 max-w-2xl text-xl font-bold leading-snug sm:text-2xl">
                Explore the model, then shape a scenario of your own.
              </p>
            </div>
            <a
              href="#demo"
              className="inline-flex shrink-0 items-center justify-center rounded-md bg-[var(--color-orange)] px-5 py-3 text-sm font-bold text-white shadow-[var(--shadow-glow)] transition-colors hover:bg-[var(--color-orange-hover)]"
            >
              Open the live demo
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-[color-mix(in_srgb,var(--color-flash-white)_15%,transparent)] bg-[var(--color-dark-slate)] px-4 py-6 text-center text-xs leading-relaxed text-[var(--color-flash-white)]/65">
        <p>
          Illustrative company; outputs are model estimates, not advice.
        </p>
        <p className="mt-2 font-mono tracking-[0.16em]">
          MERIDIAN ERM / CONNECTED RISK FOR A COMPLEX WORLD
        </p>
        <Link
          to="/methods"
          className="mt-3 inline-block font-semibold text-[var(--color-flash-white)] underline decoration-[var(--color-orange)] underline-offset-4"
        >
          Inspect data &amp; methods
        </Link>
      </footer>
    </div>
  )
}
