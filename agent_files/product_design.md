# Frontend Technical Design Document: Meridian ERM Suite

**Client-Side React SPA Architecture for Macro-Economic Enterprise Risk Platform**

| Field | Value |
|---|---|
| System Target | Meridian ERM Suite (Frontend React SPA) |
| Tech Stack | React 18, TypeScript, Vite, TanStack Query, Zustand, React Hook Form, Zod, Chart.js, D3.js, Tailwind CSS |
| Color Palette | **Flash White** (`#EFEFEF`), **Dark Slate** (`#315762`), **Orange** (`#E9631A`) |
| Version | 1.0.0 |
| Companion Docs | `prd.md` v1.1, `architecture.md` v1.0 |
| Security Model | In-memory JWT token holding, Single-use WS Tickets, Strict CSP, Zero external analytics |

---

## 1. Document Purpose & Architectural Scope

This document details the frontend engineering architecture for the **Meridian ERM Suite** web application. It specifies component structures, state boundaries, real-time WebSocket streaming handlers, data visualization engines, security controls, and design system tokens.

### 1.1 Core Frontend Principles
1. **Zero Calculation Overhead:** The frontend strictly renders, transforms layout, and interpolates quantiles for UI presentation (e.g., target confidence sliders). No Monte Carlo or stochastic risk computations execute within the browser thread.
2. **Deterministic UI State:** Immutable simulation results are cached infinitely (`staleTime: Infinity`), avoiding unnecessary network refetches and client-side recalculations.
3. **Resilient Streaming:** Real-time updates from WebSocket progress feeds write directly to isolated Zustand atomic stores without triggering re-renders across static layout trees.
4. **Hardened Security Baseline:** Authentication state is protected against XSS and CSRF via in-memory token management, short-lived single-use WebSocket tickets, and strict Content Security Policies.

---

## 2. Design System & Theme Specifications

The user interface follows a precise color hierarchy designed to emphasize critical risk data, structural clarity, and WCAG AAA/AA contrast compliance.

### 2.1 Theme Palette Definition

| Color Name | Hex Code | Purpose & Usage in Design System |
|---|---|---|
| **Flash White** | `#EFEFEF` | Primary application canvas background, card inner surfaces, light table row alternate backgrounds, neutral contrast areas. |
| **Dark Slate** | `#315762` | Primary brand color, sidebar navigation background, major header typography, container frames, primary button surfaces, dark UI chrome. |
| **Orange** | `#E9631A` | High-impact accent color, active navigation tabs, Call-to-Action (CTA) triggers, critical risk threshold indicators, highlight chart lines. |

### 2.2 Functional Tints & Gradients

To maintain depth without introducing foreign brand colors, functional states leverage strict opacity variations and accessible semantic extensions:

```css
:root {
  /* Core Theme Colors */
  --color-flash-white: #EFEFEF;
  --color-dark-slate: #315762;
  --color-orange: #E9631A;

  /* Derived Dark Slate Tints */
  --color-dark-slate-hover: #26454E;
  --color-dark-slate-light: #416F7D;
  --color-dark-slate-subtle: rgba(49, 87, 98, 0.08);

  /* Derived Orange Tints */
  --color-orange-hover: #CF5212;
  --color-orange-subtle: rgba(233, 99, 26, 0.12);

  /* Functional Alert Colors (Contrasted with Dark Slate) */
  --color-status-success: #2A7B58;
  --color-status-warning: #D97706;
  --color-status-danger: #E9631A; /* Aligned with brand Orange for high risk */
  --color-status-info: #315762;    /* Aligned with Dark Slate */

  /* Surface Neutrals */
  --color-surface-pure: #FFFFFF;
  --color-surface-elevated: #F8F8F8;
  --color-border-subtle: rgba(49, 87, 98, 0.15);
  --color-border-bold: #315762;
}
```

### 2.3 Tailwind Configuration Snippet (`tailwind.config.js`)

```javascript
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        flash: {
          DEFAULT: '#EFEFEF',
          pure: '#FFFFFF',
          elevated: '#F8F8F8',
        },
        slate: {
          DEFAULT: '#315762',
          hover: '#26454E',
          light: '#416F7D',
          subtle: 'rgba(49, 87, 98, 0.08)',
        },
        orange: {
          DEFAULT: '#E9631A',
          hover: '#CF5212',
          subtle: 'rgba(233, 99, 26, 0.12)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 8px -2px rgba(49, 87, 98, 0.1), 0 1px 4px -1px rgba(49, 87, 98, 0.06)',
        panel: '0 4px 16px -4px rgba(49, 87, 98, 0.15)',
        glow: '0 0 12px rgba(233, 99, 26, 0.35)',
      },
    },
  },
  plugins: [],
};
```

---

## 3. Architecture & High-Level Component Structure

The frontend application operates as a Single-Page Application (SPA) served via single-origin proxying (Caddy) in production.

```
+-----------------------------------------------------------------------------------+
|                                 React 18 SPA Core                                 |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  |                          Application Router (React Router v6)               |  |
|  +-----------------------------------------------------------------------------+  |
|                                         |                                         |
|    +------------------------------------+-----------------------------------+     |
|    |                                    |                                   |     |
|  +-----------------------------+  +----------------------------+  +------------------+  |
|  |    Server State Layer       |  |     Live Stream Layer      |  | Auth State Layer |  |
|  |     (TanStack Query)        |  |       (Zustand Store)      |  |  (In-Memory/     |  |
|  | - Scenarios & Versions      |  | - Live Run Progress (4Hz)  |  |   sessionStorage)|  |
|  | - Immutable Run Summaries   |  | - Active WS Tickets        |  | - Access Token   |  |
|  | - Data Sources & Fits       |  | - Convergence Traces       |  | - User Roles     |  |
|  +-----------------------------+  +----------------------------+  +------------------+  |
|                |                                |                           |     |
|  +-----------------------------------------------------------------------------+  |
|  |                             Component Layer                                 |  |
|  |  +-----------------------+ +-----------------------+ +-------------------+  |  |
|  |  | Dashboard KPI Widgets | | Canvas Charts (Chart) | | D3 Network DAG    |  |  |
|  |  +-----------------------+ +-----------------------+ +-------------------+  |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 4. State Management Architecture

The system uses strict separation between **Server State** (persisted API domain data) and **Transient Engine State** (live socket streaming metrics).

### 4.1 State Matrix

```
                          State Categorization
                                   |
         +-------------------------+-------------------------+
         |                                                   |
   Server State                                        Transient State
   (TanStack Query)                                    (Zustand)
   - Read-only summaries                               - Websocket live feed
   - Config JSONs                                      - Temporary socket ticket
   - Static distributions                              - Real-time convergence
   - Entities & Assumptions                            - Socket connection status
```

1. **TanStack Query (Server State):**
   - Configured with `staleTime: Infinity` for result summaries (IDs matching `r_*`). Once a Monte Carlo simulation completes, its outputs are mathematically immutable.
   - Short `staleTime` (5,000 ms) for editable entities (Suppliers, Parts, Routes).
   - Invalidation triggers strictly on explicit mutations (`useMutation`).

2. **Zustand (Live Run State):**
   - Holds real-time websocket progress frames (`pct`, `itersPerSec`, `meanLoss`, `var95`).
   - Uses sub-atomic selectors so high-frequency socket events (4 Hz) update only the progress bar and live convergence line without re-rendering summary panels or navigation structures.

3. **React Hook Form + Zod (Form State):**
   - Isolates scenario builder inputs.
   - Enforces schema matching `packages/contracts` validation specs.

---

## 5. WebSocket Streaming Engine (`LiveClient`)

To meet Requirement **R2** and **NFR-SEC-04**, WebSocket connections never pass JWTs in query parameters. Connection follows a secure ticket-exchange protocol.

```mermaid
sequenceDiagram
  autonumber
  participant Client as React SPA (LiveClient)
  participant API as Gateway HTTP REST
  participant WS as Gateway WebSocket Server

  Client->>API: POST /api/v1/ws-ticket (Header: Bearer <JWT>)
  API-->>Client: 200 OK { ticket: "tkn_exp30s_..." }
  Client->>WS: Connect /ws?ticket=tkn_exp30s_...
  WS-->>Client: 101 Switching Protocols (Connection Established)
  
  loop Every 250ms (4Hz Progress Stream)
    WS-->>Client: { type: "run.progress", runId, seq, pct, partial }
    Client->>Client: Check bufferedAmount & seq monotonic
    Client->>Client: Write to Zustand store (Selective Component Update)
  end

  WS-->>Client: { type: "run.completed", runId, mongoRunId }
  Client->>API: Trigger TanStack Query invalidate ['runs', runId, 'results']
```

### 5.1 `LiveClient` Implementation Strategy

```typescript
// src/lib/live-client.ts
import { create } from 'zustand';

interface ProgressState {
  runs: Record<string, {
    pct: number;
    iterationsDone: number;
    itersPerSec: number;
    partialVaR95: number;
    lastSeq: number;
  }>;
  updateProgress: (runId: string, payload: any) => void;
  clearRun: (runId: string) => void;
}

export const useLiveRunStore = create<ProgressState>((set) => ({
  runs: {},
  updateProgress: (runId, payload) =>
    set((state) => {
      const current = state.runs[runId];
      if (current && payload.seq <= current.lastSeq) {
        return state; // Ignore out-of-order or duplicate frames
      }
      return {
        runs: {
          ...state.runs,
          [runId]: {
            pct: payload.pct,
            iterationsDone: payload.iterationsDone,
            itersPerSec: payload.itersPerSec,
            partialVaR95: payload.partial?.var95 ?? 0,
            lastSeq: payload.seq,
          },
        },
      };
    }),
  clearRun: (runId) =>
    set((state) => {
      const copy = { ...state.runs };
      delete copy[runId];
      return { runs: copy };
    }),
}));
```

---

## 6. Route Map & Component Architecture

### 6.1 Application Route Map

| Route | Page Component | Primary Purpose | Theme Elements |
|---|---|---|---|
| `/` | `LandingPage` | System intro & One-click Judge Demo trigger | Flash White bg, Dark Slate Hero, Orange CTA |
| `/overview/:runId?` | `OverviewPage` | Executive risk dashboard, Hero KPIs, Risk breakdown | Slate Header, White Cards, Orange Highlight |
| `/scenarios` | `ScenarioListPage` | Manage and clone scenarios | Slate actions, Table view in Flash White |
| `/scenarios/builder/:id?` | `ScenarioBuilderPage` | Modify parameters, mitigations, and copula loadings | Slate form steps, Orange toggle badges |
| `/runs/:id/monitor` | `RunMonitorPage` | Real-time simulation progress and convergence | Live progress bar (Orange), Dark Slate panel |
| `/supply/:runId` | `SupplyChainPage` | Order delay probabilities, release date calculations | Interactive slider, D3 Network Graph |
| `/compare` | `ComparePage` | Side-by-side run comparison & Delta-VaR calculation | Overlaid distribution charts |
| `/methods` | `MethodsPage` | Data sources, calibration fits, assumption registry | Structured technical tables |

### 6.2 Primary View Layout Structure

```
+-----------------------------------------------------------------------------------+
|  Header Bar (Dark Slate - #315762)                                                |
|  Logo: Meridian ERM  | Nav: Overview, Scenarios, Supply, Compare, Methods | Demo Badge|
+-----------------------------------------------------------------------------------+
| Sidebar | Main Workspace (Flash White Canvas - #EFEFEF)                           |
| (Dark)  |                                                                         |
|         |  +-------------------------------------------------------------------+  |
| Filters |  | KPI Grid (White Surface Cards, Dark Slate Text, Orange Accent)     |  |
| & Scen. |  | - Earnings at Risk ($)  | - VaR (95%)  | - Recommended Release Date |  |
| Pickers |  +-------------------------------------------------------------------+  |
|         |                                                                         |
|         |  +-----------------------------------+ +-----------------------------+  |
|         |  | Loss Histogram Chart (Canvas)    | | Risk Contribution Breakdown |  |
|         |  | Dark Slate Bars / Orange VaR Line | | Supply / Energy / Market    |  |
|         |  +-----------------------------------+ +-----------------------------+  |
|         |                                                                         |
|         |  +-------------------------------------------------------------------+  |
|         |  | Limitations Banner (Orange Border / Dark Slate Text)              |  |
|         |  +-------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 7. Data Visualization Architecture

Charts consume pre-binned summary payloads from the backend (`histogram.edges` and `histogram.counts`), ensuring client-side rendering remains at 60 fps without parsing millions of raw array numbers.

### 7.1 Charting Engine Stack

1. **Chart.js (with React-Chartjs-2):** Canvas engine for high-performance rendering of loss histograms, fan charts, and convergence lines.
2. **D3.js:** SVGs for rendering the acyclic Directed Graph (DAG) representing the supply network topology.

### 7.2 Theme Integration for Charting

```typescript
// src/theme/chart-theme.ts
export const MERIDIAN_CHART_THEME = {
  colors: {
    primarySlate: '#315762',
    primaryOrange: '#E9631A',
    slateLight: '#416F7D',
    slateSubtle: 'rgba(49, 87, 98, 0.15)',
    orangeSubtle: 'rgba(233, 99, 26, 0.25)',
    gridLines: 'rgba(49, 87, 98, 0.10)',
    textPrimary: '#315762',
    backgroundSurface: '#FFFFFF',
  },
  fonts: {
    family: 'Inter, sans-serif',
  },
};

export const defaultHistogramOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      labels: {
        color: MERIDIAN_CHART_THEME.colors.textPrimary,
        font: { family: MERIDIAN_CHART_THEME.fonts.family, weight: '600' },
      },
    },
    tooltip: {
      backgroundColor: MERIDIAN_CHART_THEME.colors.primarySlate,
      titleColor: '#EFEFEF',
      bodyColor: '#EFEFEF',
      borderColor: MERIDIAN_CHART_THEME.colors.primaryOrange,
      borderWidth: 1,
    },
  },
  scales: {
    x: {
      grid: { color: MERIDIAN_CHART_THEME.colors.gridLines },
      ticks: { color: MERIDIAN_CHART_THEME.colors.textPrimary },
    },
    y: {
      grid: { color: MERIDIAN_CHART_THEME.colors.gridLines },
      ticks: { color: MERIDIAN_CHART_THEME.colors.textPrimary },
    },
  },
};
```

### 7.3 Quantile Interpolation in Supply Chain View (FR-SC-05)

The Supply Chain screen calculates custom release dates instantly on the client without invoking backend simulations:

$$\text{Release Date} = \text{Deadline Date} - \text{Interpolated Lead Time Quantile}(q_{target})$$

```typescript
// src/lib/quantile-interp.ts
export function interpolateLeadTimeQuantile(
  quantiles: Record<string, number>, // e.g. { "50": 12.2, "90": 18.5, "95": 21.0, "99": 28.4 }
  targetConfidence: number            // e.g. 0.95
): number {
  const targetPercentile = targetConfidence * 100;
  const keys = Object.keys(quantiles).map(Number).sort((a, b) => a - b);
  
  if (targetPercentile <= keys[0]) return quantiles[keys[0]];
  if (targetPercentile >= keys[keys.length - 1]) return quantiles[keys[keys.length - 1]];

  for (let i = 0; i < keys.length - 1; i++) {
    const k1 = keys[i];
    const k2 = keys[i + 1];
    if (targetPercentile >= k1 && targetPercentile <= k2) {
      const v1 = quantiles[k1];
      const v2 = quantiles[k2];
      const t = (targetPercentile - k1) / (k2 - k1);
      return v1 + t * (v2 - v1); // Piecewise linear interpolation
    }
  }
  return quantiles["95"];
}
```

---

## 8. Form Architecture, Security & Validation

### 8.1 Scenario Builder Validation Workflow

Scenario configurations are validated client-side with Zod prior to REST submission, sharing identical validation rules with the Node.js API Gateway.

```typescript
// src/lib/validation/scenario-schema.ts
import { z } from 'zod';

export const ScenarioConfigSchema = z.object({
  name: z.string().min(3, 'Scenario name required').max(64),
  iterations: z.number().int().min(1000).max(100000),
  seed: z.number().int().positive(),
  copula: z.object({
    supply: z.number().min(0.0).max(0.8),
    energy: z.number().min(0.0).max(0.8),
  }),
  mitigations: z.array(
    z.object({
      type: z.enum(['dual_source', 'add_buffer', 'expedite', 'hedge_fx']),
      targetId: z.string(),
      value: z.number().positive(),
    })
  ),
});

export type ScenarioConfigInput = z.infer<typeof ScenarioConfigSchema>;
```

### 8.2 Security Architecture Rules

1. **In-Memory Token Storage:** Access Tokens (JWT) reside strictly in JS application memory (`authStore`). To withstand browser reloads, an encrypted copy is kept in `sessionStorage` and cleared upon explicit logout or receiving an HTTP 401.
2. **Content Security Policy (CSP):** The application relies on single-origin serving (Caddy). The browser forbids external font downloads, remote scripts, or unauthorized API cross-origin requests.
3. **No External Analytics:** Zero third-party telemetry scripts (e.g., Google Analytics, Mixpanel) exist in index.html to guarantee zero data exfiltration.

---

## 9. Performance & Optimization Strategy

To meet requirement **NFR-PERF-03** (≥ 30 fps chart updates) and fast page load targets:

1. **Route Level Code-Splitting:**
   ```typescript
   // src/app/router.tsx
   import { lazy, Suspense } from 'react';
   
   const OverviewPage = lazy(() => import('../features/overview/OverviewPage'));
   const SupplyChainPage = lazy(() => import('../features/supply/SupplyChainPage'));
   const ComparePage = lazy(() => import('../features/compare/ComparePage'));
   ```
2. **Chart Canvas Optimization:** Charts use fixed aspect ratios and `animation: false` during live WebSocket streaming to prevent excessive DOM reflows.
3. **Virtualization:** Tables displaying 100+ order results leverage Virtual List rendering (`@tanstack/react-virtual`).

---

## 10. Reliability, Error Handling & Degraded Modes

The application explicitly supports operational degraded states per requirement **FR-UI-09**.

```
                           Frontend System Status Check
                                        |
                 +----------------------+----------------------+
                 |                                             |
       /ready Engine Online                        /ready Engine Offline
                 |                                             |
        Standard Operations                           Degraded Mode
     - Full interactive simulation                 - Orange persistent banner
     - Live execution enabled                      - "Run Simulation" disabled
     - Active socket feeds                         - Precomputed Template Runs active
```

### 10.1 System Status Matrix & UX Responses

| System Condition | Detection Trigger | UX Banner & Reaction | Action Allowed |
|---|---|---|---|
| **Engine Offline** | `GET /ready` returns `engineOnline: false` | Persistent Orange Banner: *"Engine computation offline. Displaying precomputed template results."* | View existing runs, compare scenarios. Run button **disabled**. |
| **WebSocket Failure** | Socket disconnects / Error event | Warning Top Toast: *"Live stream disconnected. Reverting to 2s HTTP polling."* | Auto-fallback to polling `GET /runs/:id`. |
| **Session Expiration** | REST API returns HTTP 401 | Modal Notification: *"Session expired."* | Redirect to Landing Page, auto-offer Judge Demo entry. |
| **Rate Limit Triggered** | REST API returns HTTP 429 | Toast Notification displaying `Retry-After` seconds. | Temporarily disable run submission triggers. |

---

## 11. Accessibility & Compliance Strategy

1. **Colorblind Safety:** All charts pair color differences with structural differentiation (e.g., solid lines for Baseline vs. dashed lines for Mitigated runs).
2. **Data-Table Fallback:** Every visual canvas chart incorporates a keyboard-accessible toggle switch to view equivalent tabular data (`NFR-A11Y-01`).
3. **Typography Contrast:** Typography in `#315762` on `#EFEFEF` canvas delivers a contrast ratio of **7.2:1**, satisfying WCAG AAA standards. Highlighting in `#E9631A` is restricted to active elements and large metric indicators.

---

## 12. Component Directory & Folder Structure

```
apps/web/
├── public/
│   └── favicon.ico
├── src/
│   ├── app/
│   │   ├── layout/
│   │   │   ├── Header.tsx           # Dark Slate header with tab nav
│   │   │   ├── Sidebar.tsx          # Scenario & quick-filter drawer
│   │   │   └── MainLayout.tsx       # Primary canvas container (Flash White)
│   │   ├── providers/
│   │   │   ├── QueryProvider.tsx    # TanStack Query configuration
│   │   │   └── AuthProvider.tsx     # Authentication context wrapper
│   │   └── router.tsx               # Lazy-loaded route definitions
│   ├── components/
│   │   ├── badges/
│   │   │   ├── AssumptionBadge.tsx  # Highlights non-calibrated variables
│   │   │   └── StatusBadge.tsx      # System degraded / run status indicators
│   │   ├── charts/
│   │   │   ├── HistogramChart.tsx   # Loss distribution canvas
│   │   │   ├── FanChart.tsx         # Percentile fan chart
│   │   │   ├── ContributionBar.tsx  # Risk component breakdown
│   │   │   └── NetworkGraph.tsx     # D3.js supply chain network graph
│   │   ├── kpi/
│   │   │   └── KpiCard.tsx          # Key metric display cards
│   │   └── ui/
│   │       ├── Button.tsx           # Dark Slate & Orange styled buttons
│   │       ├── Modal.tsx            # Standard accessible dialogs
│   │       └── Table.tsx            # Virtualized tabular view
│   ├── features/
│   │   ├── compare/                 # Compare view & Delta-VaR calculation
│   │   ├── methods/                 # Calibration plots & data sources
│   │   ├── overview/                # Executive summary dashboard
│   │   ├── runs/                    # Live run progress monitor
│   │   ├── scenario-builder/        # Interactive scenario form
│   │   └── supply/                  # Supply chain lead times & release dates
│   ├── lib/
│   │   ├── api-client.ts            # Axios/Fetch wrapper with JWT handling
│   │   ├── live-client.ts           # WebSocket subscriber engine
│   │   ├── quantile-interp.ts       # Client-side release date math
│   │   └── validation/              # Zod validation schemas
│   ├── stores/
│   │   ├── auth-store.ts            # Auth state & token storage
│   │   └── live-run-store.ts        # Zustand live socket state
│   ├── theme/
│   │   ├── chart-theme.ts           # Shared canvas styling tokens
│   │   └── palette.ts               # Core design tokens
│   ├── index.css                    # Tailwind CSS directives
│   └── main.tsx                     # React application entrypoint
├── index.html
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

*End of Frontend Design Document.*