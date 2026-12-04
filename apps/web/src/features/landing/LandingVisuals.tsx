const SPHERE_ROTATIONS = [0, 30, 60, 90, 120, 150] as const
const NODE_ROTATIONS = [0, 60, 120] as const

const SPHERE_NODES = NODE_ROTATIONS.flatMap((rotation) =>
  Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2
    const x = Math.cos(angle) * 218
    const y = Math.sin(angle) * 68
    const radians = (rotation * Math.PI) / 180
    return {
      cx: 300 + x * Math.cos(radians) - y * Math.sin(radians),
      cy: 300 + x * Math.sin(radians) + y * Math.cos(radians),
    }
  }),
)

const GRID_NODES = [
  [210, 180],
  [470, 130],
  [740, 230],
  [980, 170],
  [330, 430],
  [620, 380],
  [880, 470],
  [1100, 390],
] as const

/** Decorative wireframe globe; flattens as the hero scrolls away. */
export function WireframeSphere() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center text-[var(--color-flash-white)]"
      style={{
        transform: 'scaleY(calc(1 - 0.8 * var(--hero-progress, 0)))',
        opacity: 'calc(0.6 - 0.6 * var(--hero-progress, 0))',
      }}
    >
      <svg
        viewBox="0 0 600 600"
        className="landing-sphere h-[min(92vw,40rem)] w-[min(92vw,40rem)]"
        focusable="false"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1">
          <circle cx="300" cy="300" r="220" strokeOpacity="0.45" />
          {SPHERE_ROTATIONS.map((rotation) => (
            <ellipse
              key={rotation}
              cx="300"
              cy="300"
              rx="220"
              ry="68"
              transform={`rotate(${rotation} 300 300)`}
              strokeOpacity="0.22"
            />
          ))}
        </g>
        <g fill="currentColor" fillOpacity="0.75">
          {SPHERE_NODES.map((node) => (
            <circle
              key={`${node.cx}-${node.cy}`}
              cx={node.cx}
              cy={node.cy}
              r="2.4"
            />
          ))}
        </g>
      </svg>
    </div>
  )
}

/** Isometric lattice that the hero globe resolves into, with a travelling pulse. */
export function IsometricField() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="landing-grid absolute inset-0" />
      <div className="landing-pulse absolute h-48 w-48 rounded-full" />
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <g
          stroke="var(--color-orange)"
          strokeOpacity="0.35"
          strokeWidth="1"
          fill="none"
        >
          <polyline points="210,180 470,130 740,230 980,170" />
          <polyline points="330,430 620,380 880,470 1100,390" />
          <line x1="470" y1="130" x2="620" y2="380" />
          <line x1="740" y1="230" x2="880" y2="470" />
        </g>
        <g fill="var(--color-orange)">
          {GRID_NODES.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.5" fillOpacity="0.8" />
          ))}
        </g>
      </svg>
    </div>
  )
}

export function RiskCascadeDiagram() {
  const channels = [
    { label: '01 / SUPPLY', title: 'Parts arrive late' },
    { label: '02 / ENERGY', title: 'Operating costs shift' },
    { label: '03 / MARKETS', title: 'Factor moves reprice risk' },
  ]

  return (
    <figure
      aria-labelledby="risk-cascade-caption"
      className="relative mx-auto max-w-5xl"
    >
      <div className="relative overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--color-flash-white)_18%,transparent)] bg-[color-mix(in_srgb,var(--color-dark-slate)_88%,black)] p-4 shadow-[var(--shadow-panel)] sm:p-8">
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 1000 190"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 top-8 hidden h-44 w-full sm:block"
        >
          <path
            d="M166 28 V104 H500 M500 28 V104 M834 28 V104 H500 M500 104 V164"
            fill="none"
            stroke="var(--color-flash-white)"
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeDasharray="5 8"
          />
          <path
            className="landing-cascade-pulse"
            d="M166 28 V104 H500 M500 28 V104 M834 28 V104 H500 M500 104 V164"
            fill="none"
            stroke="var(--color-orange)"
            strokeWidth="2"
            strokeDasharray="20 760"
            pathLength="780"
          />
          <circle
            className="landing-cascade-node"
            cx="500"
            cy="104"
            r="7"
            fill="var(--color-orange)"
          />
        </svg>

        <div className="relative grid gap-3 sm:grid-cols-3 sm:gap-5">
          {channels.map((channel) => (
            <div
              key={channel.label}
              className="min-h-24 rounded-xl border border-[color-mix(in_srgb,var(--color-flash-white)_16%,transparent)] bg-[var(--color-dark-slate)]/95 p-4"
            >
              <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-[var(--color-orange)]">
                {channel.label}
              </span>
              <p className="mt-3 text-sm font-semibold text-[var(--color-flash-white)] sm:text-base">
                {channel.title}
              </p>
            </div>
          ))}
        </div>

        <div className="relative mt-4 flex justify-center sm:mt-12">
          <div className="w-full max-w-md rounded-xl border border-[var(--color-orange)]/70 bg-[var(--color-dark-slate)] px-5 py-4 text-center shadow-[var(--shadow-glow)]">
            <span className="font-mono text-[0.65rem] font-semibold tracking-[0.18em] text-[var(--color-orange)]">
              AGGREGATED OUTCOME
            </span>
            <p className="mt-1 text-lg font-bold text-[var(--color-flash-white)]">
              Quarterly earnings at risk
            </p>
            <p className="mt-1 text-xs text-[var(--color-flash-white)]/70">
              VaR · CVaR · probability of earnings miss
            </p>
          </div>
        </div>
      </div>
      <figcaption
        id="risk-cascade-caption"
        className="mt-3 text-center text-xs text-[var(--color-flash-white)]/65"
      >
        One illustrative risk chain—not a live result. Shared stress links
        operational and market uncertainty.
      </figcaption>
    </figure>
  )
}
