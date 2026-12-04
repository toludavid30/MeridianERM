# Frontend Rules: Meridian ERM Suite (React SPA)

**Binding rules for everyone who writes or reviews code in `apps/web`.**

| Field | Value |
|---|---|
| Version | 1.0 |
| Date | October 30, 2026 |
| Applies to | `apps/web` (React 18, TypeScript, Vite, TanStack Query, Zustand, React Hook Form, Zod, Chart.js, D3, Tailwind, React Router) |
| Companion docs | `architecture.md` v1.0 (§5 Frontend, §12 Contracts, §13 Security), `prd.md` v1.1 |
| Keywords | **MUST** / **MUST NOT** = merge-blocking. **SHOULD** = default, deviate with a PR note. |

---

## 0. How to Use This Document

1. Skim Section 1 (Ponytail) and Section 3 (Security) before your first PR.
2. Section 14 is the PR checklist. Reviewers tick it; authors self-check first.
3. If a rule conflicts with the deadline (freeze Nov 8, 6 pm), the security rules (Sections 3 to 6) win. Everything else may be traded with a one-line note in `architecture.md` §20.2.

---

## 1. Ponytail: Smallest Complete Change (applies to every PR)

The best code is the code never written. We have 13 days and four people; every extra line is a line to test, secure and maintain.

### 1.1 Decision ladder (take the first option that fully works)

1. **Does it need to exist?** Skip features, options and flexibility nobody asked for. Name what you skipped in the PR description in one line. A vague ticket gets the smallest version that does the core job.
2. **Already in this codebase?** Reuse the existing component, hook, helper or pattern, used the way the surrounding code uses it (`components/charts`, `lib/api-client.ts`, shared Zod schemas).
3. **Platform or standard library?** Native `fetch`, `URL`, `URLSearchParams`, `Intl`, `AbortController`, `crypto.randomUUID`, HTML validation attributes. A house component beats a native widget.
4. **Installed dependency?** Use it. **No new dependency for a few lines of code.** A new dependency needs a PR note: size, maintenance status, why the platform or an installed package cannot do it.
5. **One line a reader gets at a glance?** Write one line.
6. **Otherwise:** the minimum code that works.

### 1.2 Over-engineering bans (merge-blocking unless justified in the PR)

| Do not | Do instead |
|---|---|
| Create a wrapper, factory, HOC, generic "BaseX" or config option for a single use | Inline it. Extract only on the **third** real use |
| Add a global store for data TanStack Query or component state already holds | Follow the state model in Section 7 |
| Convert or reshape API data "for convenience" | Use the shape the contract gives you |
| Add `for later` props, feature flags, unused exports or dead branches | Delete them |
| Add a UI library, form library, date library, state library or animation library | Tailwind + existing stack |
| Write a custom hook that wraps one call | Call the call |
| Write comments that restate the code | Comment only the **why** the code cannot show, one line |
| Build a plugin or registry system for charts, routes or forms | Add one file and one line to the existing list |

### 1.3 Lazy about the solution, never about the change

- **Reach every place the change touches:** callers, tests, fixtures, types in `packages/contracts`, route map, mocks. Before editing a function, `grep` every caller; fix the root cause once in shared code.
- **Moved or merged code keeps its validation and error handling.**
- **Between equally small options, take the one that is correct on edge cases** (empty, null, 401, 429, offline, duplicate event).
- **Non-trivial new logic gets one small test** (a branch, loop, parser, anything touching auth, quantiles or money). Trivial changes need none.
- **Known shortcut = one-line comment** in this form: `// shortcut: <the limit>, <when to upgrade>`.

### 1.4 Never cut (Ponytail's exceptions)

Validation at trust boundaries, error handling that prevents data loss, security, accessibility, anything the PRD or ticket explicitly requires. "Lazy" never applies to these.

### 1.5 Ponytail PR footer (required)

Every PR description ends with one or two lines: **what was skipped or not checked, and any risk the reviewer must know.**

---

## 2. Architecture Boundaries (from `architecture.md` §3.3, §5)

| Rule | Detail |
|---|---|
| **MUST NOT** put risk math in the browser | The only exception is presentation derivations from stored quantiles (e.g., release date for a chosen confidence, `lib/quantile-interp.ts`). No VaR, CVaR, GBM, sampling or copula code |
| **MUST NOT** access PostgreSQL, MongoDB or RabbitMQ directly | The SPA talks to the gateway only: REST under `/api/v1`, one WebSocket at `/ws` |
| **MUST** use single-origin paths | Relative URLs (`/api/v1/...`, `/ws`). No hard-coded hosts, no CORS workarounds |
| **MUST** treat results as immutable | No UI that edits a completed run. Edits create a new scenario version and a new run |
| **MUST** render the limitations banner on every results screen | Non-dismissible: "Illustrative company; outputs are model estimates, not advice" (FR-UI-06) |
| **MUST** label assumptions | Anything from the assumption registry carries the "Assumption" badge; never show an assumption as data |
| **MUST** state sign convention and units | Loss positive, earnings impact negative; currency and "per quarter" on every risk chart axis |

---

## 3. Security Rules

The data is low-sensitivity; the assets are **demo availability** and **integrity of results**. The browser is untrusted-by-design: nothing the SPA enforces counts as authorization. The gateway enforces; the SPA behaves safely and reveals nothing extra.

### 3.1 Insecure Direct Object Reference (IDOR) and indirect object referencing

Run IDs, scenario IDs and entity IDs travel in URLs, query strings and WebSocket events. Attackers edit them. Rules:

| # | Rule |
|---|---|
| **IDOR-1** | **The server is the only authority on ownership.** The SPA **MUST NOT** use client-side checks (`if (run.ownerId === me.id)`) as access control. They may only hide irrelevant UI; the API must reject unauthorized access regardless |
| **IDOR-2** | **Never construct or guess identifiers.** IDs come from API responses only (`r_` + ULID for runs). No incrementing numbers, no "try next ID", no deriving one ID from another on the client |
| **IDOR-3** | **Never trust an ID that came from the URL, query string, `sessionStorage`, `localStorage` or a WebSocket message.** Validate its shape with Zod before use (e.g., `/^r_[0-9A-HJKMNP-TV-Z]{26}$/` for run IDs). Invalid shape means redirect to a safe route and do **not** call the API |
| **IDOR-4** | **Resource requests are scoped by the session, never by a client-supplied owner.** The SPA **MUST NOT** send `userId`, `ownerId`, `role` or `isTemplate` in any request body or query. If a form or type contains such a field, delete it |
| **IDOR-5** | **Treat `403` and `404` identically in the UI** ("This item isn't available"). Do not reveal whether another user's resource exists |
| **IDOR-6** | **Compare view (`/compare?ids=a,b,c`):** parse, deduplicate, cap at 3, validate each ID's shape, then let the server decide. Silently dropping an unauthorized ID **MUST NOT** change what the UI says about it; show the server's error state for the whole comparison |
| **IDOR-7** | **Never cache across identities.** Query keys for user-scoped data **MUST** include the current `userId` (`['runs', userId, runId]`). On logout, token expiry (401), or demo-user change, call `queryClient.clear()` and reset every Zustand store |
| **IDOR-8** | **WebSocket events are server-filtered, but the client still verifies.** Ignore any event whose `runId` is not in the set of runs the current session knows about (from `GET /runs` or a run it started). Never create UI state for an unknown `runId` |
| **IDOR-9** | **Reference by opaque ID, never by name or path.** Do not put emails, file paths, collection names, SQL fragments or other internal identifiers in URLs or requests. Filenames shown to users are display-only |
| **IDOR-10** | **Template runs** (`is_template = true`) are the only shared objects. Treat them as read-only: hide mutation controls and expect `403` if a request is attempted anyway |
| **IDOR-11** | **Deep links are not capabilities.** A shared URL gives no access by itself. If a visitor lacks access, they see the unavailable state, never partial data from a cache |
| **IDOR-12** | **Open-redirect protection:** any `returnTo`/`redirect` param is accepted only if it is a same-origin relative path starting with a single `/` (not `//` or a scheme). Otherwise go to `/` |

### 3.2 Authentication and token handling (ADR-013)

- **MUST** keep the JWT in memory with a `sessionStorage` mirror for refresh survival (`stores/auth.ts`, `lib/auth.ts`). **MUST NOT** use `localStorage` or cookies for the token, and **MUST NOT** put it in URLs.
- **MUST** attach the token only in `lib/api-client.ts` (`Authorization: Bearer`). No component calls `fetch` directly.
- **MUST** clear the token and all caches on logout and on any `401`, then route to landing (offer the judge demo again).
- **MUST NOT** log tokens, tickets, passwords or connection strings (also not in `console.*`, error boundaries or analytics; there is no analytics).
- **WebSocket:** `POST /ws-ticket`, then connect `/ws?ticket=<ticket>` within 30 s. Tickets are single-use: request a fresh one on every (re)connect, never reuse or store one.
- **MUST NOT** decode the JWT to make authorization decisions. Use `GET /auth/me` for role-dependent UI hints, and remember the server still enforces.
- Demo users: honor the displayed limits (≤ 20,000 iterations, 1 concurrent run) in the UI as a convenience only; the server enforces.

### 3.3 XSS and rendering safety

| Rule | Detail |
|---|---|
| **XSS-1** | **MUST NOT** use `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, or string-based `setTimeout`/`setInterval`. ESLint rules enforce this (Section 12) |
| **XSS-2** | Render all server and user text as **React text nodes** (auto-escaped). Scenario names, assumption rationales, data-source notes, error messages and DQ reject reasons are untrusted strings |
| **XSS-3** | The plain-language summary (FR-UI-02) is **template-generated from numbers** using React elements, never concatenated HTML |
| **XSS-4** | If rich text is ever genuinely required (it is not today), stop and raise it in `architecture.md` §20. Do not add a sanitizer library on your own |
| **XSS-5** | **URLs from data** (source URLs on Methods, license links): render as links only if `new URL(x).protocol === 'https:'`; otherwise render as plain text. Use `rel="noopener noreferrer"` and `target="_blank"` only on external links |
| **XSS-6** | **Chart.js / D3:** pass labels and tooltips as plain strings; never use HTML tooltips from data; D3 uses `.text()`, never `.html()` |
| **XSS-7** | **No third-party scripts, fonts, CDNs, iframes or analytics.** Everything is bundled and served from `'self'`. This keeps the CSP strict |
| **XSS-8** | Do not inject inline `<script>` or inline event-handler attributes. Inline `style` is avoided; use Tailwind classes |
| **XSS-9** | Spreadsheet/CSV formula injection: if the client ever builds a CSV (exports are server-side today), prefix cells starting with `=`, `+`, `-`, `@`, tab or CR with `'` |

### 3.4 Content Security Policy compatibility

Caddy sends: `default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'`. Code **MUST** work under it: no inline scripts, no `eval`, no external requests. Any change that needs a CSP relaxation is rejected unless approved in the decision log.

### 3.5 Dependencies and supply chain

- Lockfile (`package-lock.json`) committed; installs use `npm ci`.
- `npm audit --audit-level=high` **MUST** pass in CI.
- New dependencies follow Ponytail 1.1 step 4 and need a PR note.
- Pin exact versions for anything touching auth, parsing or rendering.
- No `postinstall` scripts from new packages without review.

### 3.6 Secrets and configuration

- No secrets in the SPA bundle. The SPA has **no** API keys, ever. `VITE_*` variables are public by definition: only non-secret flags (e.g., `VITE_APP_VERSION`).
- `.env.example` committed; `.env` git-ignored.
- Build output **MUST NOT** include source maps in the production deploy served to judges (or serve them only behind the repo, not the origin).

### 3.7 Error messages and information disclosure

- Show the API's `error.code` and the plain-language mapping from `packages/contracts` error codes. **MUST NOT** display stack traces, SQL, raw server messages or `details` verbatim.
- Unknown error codes fall back to a generic message plus the request ID for support.
- `console.error` in production builds is limited to a redacted summary (no payloads, no tokens).

---

## 4. Input Validation Rules (every input, every form)

**Principle: validate on input, validate again at the boundary, never trust the result of either.** Client validation is UX. Server validation (Zod in the gateway, JSON Schema for engine messages) is security. We need both, from the **same schemas**.

### 4.1 One schema per shape, shared

| Rule | Detail |
|---|---|
| **VAL-1** | Every form field, route param, query-string param, `localStorage`/`sessionStorage` read, WebSocket message and API response **MUST** be validated by a Zod schema from `packages/contracts`. No ad-hoc `if (typeof x === 'string')` checks |
| **VAL-2** | **No local copies of schemas.** If a schema is missing, add it to `packages/contracts`, so the gateway validates the same shape. Never fork a schema in `apps/web` |
| **VAL-3** | TypeScript types **MUST** be derived with `z.infer<typeof Schema>` and re-exported from `types/`. No hand-written duplicate types |
| **VAL-4** | Schemas are **strict**: `z.object({...}).strict()` for requests, so unknown fields are rejected rather than passed along (also enforces IDOR-4) |
| **VAL-5** | Every string has `.trim()` where appropriate and a `.max()` bound; every number has `.min()`, `.max()` and `.finite()` (and `.int()` where integral); every array has `.max()`; every enum is a closed `z.enum`. **No unbounded input** |
| **VAL-6** | Use `safeParse`, never `parse`, at runtime boundaries; handle failure explicitly (field error, safe route, or error state). Never swallow the failure silently |

### 4.2 Forms (React Hook Form + Zod)

- **MUST** use `useForm` with `zodResolver(Schema)` for every form: login, register, Scenario Builder, run launcher (iterations/seed), assumption-adjacent controls, entity CRUD.
- **MUST** set `mode: 'onBlur'` (or `onChange` for numeric sliders) and also re-validate on submit.
- Field errors **MUST** be shown next to the field, programmatically associated (`aria-invalid`, `aria-describedby`), and explain the fix ("Iterations must be between 1,000 and 20,000 for demo accounts").
- **MUST** disable the submit button while submitting (prevents duplicate runs) **and** rely on the server's idempotent/limit checks.
- Prefer the **platform's constraints too** (`type="email"`, `inputMode`, `min`, `max`, `step`, `maxLength`, `autoComplete`), because they are free and improve mobile input. They supplement, never replace, Zod.
- Password fields: `type="password"`, `autoComplete="current-password"` / `"new-password"`, no paste blocking, no password hints in the DOM, value never logged or stored in client state beyond the form.

### 4.3 Field-specific bounds (match the PRD; server remains authoritative)

| Field | Rule |
|---|---|
| Email | Valid format, ≤ 254 chars, lowercased and trimmed |
| Password | ≥ 12 chars, ≤ 128; no composition theatre; server hashes (Argon2id) |
| Iterations | Integer, 1,000 to 100,000 (demo role: ≤ 20,000) |
| Seed | Unsigned 64-bit integer **as a decimal string** in JSON (never a JS `number`; avoids precision loss) |
| Probabilities | Finite number in `[0, 1]` |
| Copula loading λ | Finite number in `[0, 0.8]` |
| Volatility multipliers, severity ranges | Finite, positive, within documented bounds; `min ≤ mode ≤ max` enforced with `.refine` |
| Scenario / entity names | 1 to 80 chars after trim; no control characters |
| Free text (notes, rationale) | ≤ 500 chars; rendered as text only |
| Confidence slider (release date) | Number in `[0.5, 0.999]`, clamped before interpolation |
| Mitigation toggles | Closed enum of known `type`s; `partId` is an opaque ID validated per IDOR-3 |

### 4.4 Route params, query strings and storage

- Every route that reads `:runId`, `:id` or `?ids=` **MUST** validate with a Zod schema in the route loader or at the top of the screen, before any query fires (IDOR-3, IDOR-6).
- Query-string state (Compare selection, chart toggles) is parsed with a schema; invalid values fall back to defaults, not to errors that echo the input.
- `sessionStorage` reads (token mirror, drafts) are parsed with `safeParse` in try/catch. Storage can be empty, tampered or throw. Never trust stored values.

### 4.5 Responses and live events are inputs too

- **API responses:** parse with the contract schema in `lib/api-client.ts` (one place). A response failing its schema becomes a typed error state ("Unexpected response"), never a half-rendered screen.
- **WebSocket frames:** `JSON.parse` in try/catch → Zod `safeParse` against the event union → check `runId` known (IDOR-8) → check monotonic `seq` → only then update the store. Drop and count malformed frames; do not crash the bus.
- **Size guard:** ignore WS frames larger than 16 KB.

---

## 5. Sanitization and Output Encoding Rules

Validation says "is this acceptable?". Sanitization says "make this safe to use in this context". In React we mostly sanitize by **not** interpreting data.

| Context | Rule |
|---|---|
| HTML text | Render as React children (auto-escaped). Never convert strings to HTML |
| HTML attributes | Pass as JSX props only; never build attribute strings. `href`/`src` from data **MUST** pass the protocol allow-list (`https:`, or same-origin relative path). Block `javascript:`, `data:` (except the CSP-allowed `img-src data:` for our own charts), `vbscript:` |
| URL building | Use `new URL()` and `URLSearchParams`; **MUST NOT** concatenate user input into paths. IDs inserted into paths are validated first (IDOR-3) and passed through `encodeURIComponent` |
| JSON bodies | Send via `JSON.stringify` of schema-parsed objects only (the `parsed.data` result, not the raw form values) |
| CSS / classNames | No user-controlled class names or inline styles. Tailwind classes come from fixed maps |
| Chart labels / tooltips | Plain strings; no HTML tooltips |
| File names (downloads) | If the client names a download, sanitize to `[A-Za-z0-9._-]` and cap length; the exports are server-generated today |
| Logging | Redact tokens, tickets, passwords; truncate long strings; never log whole request bodies |

**Normalization on input:** trim whitespace, normalize Unicode to NFC for names, collapse repeated spaces, strip control characters (`\u0000-\u001F`, `\u007F`). Implement once as a Zod `.transform` helper in `packages/contracts` and reuse it (Ponytail: one helper, not one per form).

**Never "sanitize by deleting characters" as a substitute for validation** of identifiers or numbers: reject invalid values instead of repairing them.

---

## 6. API Client and Networking Rules

- **One module**: `lib/api-client.ts` is the only code that calls `fetch`. It adds the token, request ID, JSON headers, a timeout via `AbortController` (default 10 s), schema-parses responses, maps errors to `{code, message}`, and handles `401`/`429`.
- **Error handling (required, never cut):**
  - `401` → clear session and caches, route to landing.
  - `403`/`404` → unified "not available" state (IDOR-5).
  - `429` → show the retry-after message; do not auto-retry writes.
  - `503` → service-unavailable state; keep template results viewable.
  - Network failure → retry idempotent reads once; never auto-retry `POST /runs`.
- **Mutations** (`POST /runs`, scenario saves) are never auto-retried, to avoid duplicate runs. The server limits are the backstop (≤ 3 active runs per user).
- **No credentials in query strings.** The only secret-like value allowed in a URL is the 30 s single-use WS ticket.
- **Rate-limit friendliness:** debounce search/filter inputs (300 ms); do not poll faster than 2 s; stop polling when the tab is hidden or the run is terminal.
- **Cancellation:** abort in-flight requests on unmount (TanStack Query passes `signal`).

---

## 7. State Management Rules (architecture.md §5.2)

| Kind of state | Where | Rule |
|---|---|---|
| Server state (entities, scenarios, run metadata, results) | TanStack Query | Results are immutable: `staleTime: Infinity`. Entities: short stale time, invalidate on mutation. Keys include `userId` (IDOR-7) |
| Live run progress | Zustand store keyed by `runId` | Latest progress snapshot plus a **downsampled** convergence trace; cleared on completion. Components subscribe with **selectors** only |
| Form state | React Hook Form | Not mirrored into Zustand or Query |
| Auth | In-memory + `sessionStorage` mirror | Cleared on logout and 401 |
| Shareable UI state (Compare selection) | URL query string | Validated per Section 4.4 |
| Everything else | Component state | Default choice |

Ponytail applies: do **not** introduce a new store or context for state that fits a row above. Do not copy server data into Zustand.

---

## 8. Live Connection Rules (architecture.md §5.3)

- **One** `LiveClient` module owns the socket: heartbeat, exponential backoff reconnect (0.5 s → 8 s, jittered), typed event bus. Components never open sockets.
- On every (re)connect: fetch a fresh ticket, then refetch `GET /runs/:id` for each run believed to be active (resync).
- Events carry a per-run `seq`. Ignore duplicates and stale events; ignore `progress` for runs already terminal.
- Progress events update the store only (not Query). Terminal events (`completed`, `failed`, `cancelled`) invalidate the run query and fetch results.
- If the WebSocket is down: show a banner and poll `GET /runs/:id` every 2 s for active runs only.
- Treat every frame as untrusted input (Section 4.5).

---

## 9. Component, TypeScript and Code Standards

### 9.1 TypeScript

- `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`.
- **MUST NOT** use `any`, `@ts-ignore` or non-null assertions (`!`) to silence errors. `@ts-expect-error` is allowed with a reason and a ticket.
- Prefer `unknown` plus a Zod parse at boundaries over type assertions (`as`). No `as` casts on external data.
- Discriminated unions for events and error codes (imported from `packages/contracts`; a CI test fails if lists drift).

### 9.2 Components

- Function components only; hooks at the top level; one exported component per file; PascalCase file names for components.
- Keep components small and presentational; data fetching lives in the feature's hooks (`features/<name>/`), not in `components/`.
- Props are typed explicitly; no spreading of unknown objects onto DOM elements (`{...props}` from data is forbidden).
- `key` props use stable IDs, never array indexes for dynamic lists.
- No business rules in components. Formatting lives in `lib/format.ts`.
- Reuse the house components: `HistogramChart`, `FanChart`, `ContributionBar`, `ConvergenceLine`, `HeatmapMatrix`, `NetworkGraph`, KPI tiles, badges, tables. **Do not create a second version of any of them.**

### 9.3 Folder and naming conventions (architecture.md §5.7)

```
apps/web/src/
  app/         router, providers, layout
  features/    overview, scenario-builder, runs, supply, compare, methods, energy, market
  components/  charts/, kpi/, badges/, tables/
  lib/         api-client.ts, live-client.ts, auth.ts, format.ts, quantile-interp.ts
  stores/      live-runs.ts, auth.ts
  theme/       palette.ts, tokens.css
  types/       (re-exported from packages/contracts)
```

- Features **MUST NOT** import from other features; share through `components/` or `lib/`.
- No circular imports (lint-enforced).
- No barrel files except `types/` (they hide dependencies and slow Vite).

### 9.4 Comments and docs

One-line comment for the **why** only. Known limits use `// shortcut: <limit>, <when to upgrade>`. Architecture-affecting changes update `docs/architecture.md` in the same PR.

---

## 10. Charts and Data Display Rules (architecture.md §5.4)

- Charts consume **binned data** from the results endpoint (histogram bins, fan percentiles). **MUST NOT** load or render raw 10,000-point arrays except on an explicit "view samples" action (P1).
- Canvas rendering (Chart.js) for distributions; D3 only for the network graph (P1, ≤ 100 nodes).
- Every chart **MUST** have: axis titles with units, a data-table toggle (accessible alternative), a colorblind-safe palette from `theme/palette.ts` only (no hard-coded colors), and an assumption/data badge where relevant.
- Never show a point estimate without its interval or distribution (design principle). KPI tiles show the value **and** its CI where available (`ci95`).
- Every number on Overview links to its method and data source (FR-UI-05).
- Formatting: use `Intl.NumberFormat` via `lib/format.ts`; never hand-roll currency or percent formatting.
- Recommended release date (FR-SC-05) is computed client-side **only** by interpolating stored quantiles in `lib/quantile-interp.ts` (clamp input, handle missing quantiles, unit-tested).

---

## 11. Accessibility, Responsiveness, Performance

### 11.1 Accessibility (never cut)

- Semantic HTML first (`button`, `nav`, `main`, `label`, `table`); ARIA only where HTML cannot express it.
- Every input has a visible `<label>`; errors are announced (`role="alert"` or `aria-live="polite"`).
- Full keyboard operation; visible focus; no focus traps except modals (which trap and restore focus).
- Colorblind-safe palette; never rely on color alone (add patterns, labels or shapes).
- Chart data-table toggle on every chart (NFR-A11Y-01).
- Automated `axe` scan on main screens in CI; no critical issues (FR-UI-07).

### 11.2 Responsiveness

Desktop and tablet; verified at 768 px (FR-UI-08). No horizontal scroll at 768 px for core screens.

### 11.3 Performance

- Route-level code splitting (`React.lazy`) for `energy`, `market` and the D3 network graph only; do not split everything.
- Subscribe with selectors so the 4 Hz progress stream re-renders only progress widgets.
- No `useMemo`/`useCallback` by default; add only with a measured problem (Ponytail).
- Budget: first-load JS ≤ 300 KB gzipped for the landing and Overview routes (SHOULD; check in CI with a size report).
- Results are read from summary documents; no refetch of samples when switching runs in Compare (FR-UI-04).

---

## 12. Tooling and Enforcement

| Tool | Setting |
|---|---|
| ESLint | `@typescript-eslint/strict`, `react-hooks`, `jsx-a11y/recommended`, `import/no-cycle`, `no-eval`, `no-implied-eval`, `no-new-func`, `react/no-danger` (error), `no-restricted-properties` for `innerHTML`/`outerHTML`/`document.write`, `no-restricted-globals` for direct `fetch` outside `lib/api-client.ts` (use an override for that file), `no-restricted-syntax` banning `localStorage` token usage |
| Prettier | Repo config; enforced in CI |
| TypeScript | `tsc --noEmit` in CI with the strict flags in 9.1 |
| Tests | Vitest + Testing Library (unit/component), Playwright (E2E judge demo → run → results → compare), `axe-core` |
| Dependencies | `npm ci`, `npm audit --audit-level=high` |
| Contract tests | Shared fixtures in `packages/contracts/fixtures` run against the web schemas |

**Minimum tests (Ponytail: one small test per non-trivial piece, no more):**

1. Every Zod schema used by a form: one valid and one invalid fixture (including boundary values and a `.strict()` extra-field rejection).
2. `quantile-interp.ts`: interior, boundary and out-of-range confidence.
3. `LiveClient` event handling: duplicate `seq`, stale `seq`, unknown `runId`, malformed frame.
4. ID validators: valid ULID run ID, malformed ID, path-traversal-looking string, `//evil.com` as `returnTo`.
5. Logout clears caches and stores (IDOR-7).

---

## 13. Degraded Modes and Error UX (architecture.md §5.6)

| Condition | Required behavior |
|---|---|
| `/ready` reports `engineOnline: false` | Persistent banner "Live simulation is unavailable; showing precomputed results." Run button disabled; template runs viewable |
| WebSocket down | Banner + 2 s polling of active runs; resync on reconnect |
| `401` | Clear session and caches, route to landing, offer judge demo |
| `403` / `404` | Unified "not available" state (no existence leak) |
| `429` | Rate-limit message with retry-after |
| Run failed | Show error code plus plain-language explanation; keep the scenario editable |
| Response fails schema | "Unexpected response" error state; never partial render |

Every screen has loading, empty, error and success states. Empty states never crash on missing optional fields.

---

## 14. Pull Request Checklist

Authors self-check; reviewers confirm. **Any unchecked security item blocks merge.**

**Ponytail**
- [ ] Smallest complete change; no unrequested features, options, wrappers or abstractions
- [ ] Reused existing components, helpers and patterns
- [ ] No new dependency (or a PR note justifies it)
- [ ] All callers, tests, fixtures and contract types the change touches are updated
- [ ] One small test for any non-trivial new logic; shortcuts commented as `shortcut: <limit>, <when to upgrade>`
- [ ] PR footer states what was skipped or not checked, and the risk

**Security: object references**
- [ ] No client-side ownership check is used as access control
- [ ] Every ID from URL, query, storage or WS is shape-validated before use
- [ ] No `userId`/`ownerId`/`role`/`isTemplate` sent by the client
- [ ] `403` and `404` handled identically
- [ ] Query keys scoped by `userId`; caches and stores cleared on logout and 401
- [ ] `returnTo`-style params restricted to same-origin relative paths

**Security: validation and sanitization**
- [ ] Every form uses RHF + `zodResolver` with a schema from `packages/contracts`
- [ ] Every number is bounded and finite; every string is trimmed and length-capped; enums are closed; schemas are `.strict()`
- [ ] Route params, query params, storage reads, API responses and WS frames are parsed with `safeParse`
- [ ] No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or string-built HTML or URLs
- [ ] Links from data pass the `https:` allow-list; external links use `rel="noopener noreferrer"`
- [ ] No token, ticket or password in logs, URLs (except the WS ticket) or `localStorage`

**Product rules**
- [ ] No risk math in the browser (except quantile interpolation)
- [ ] Limitations banner, assumption badges, sign convention and units present on results screens
- [ ] Charts use binned data, the shared palette and a data-table toggle
- [ ] Loading, empty, error and degraded states handled
- [ ] Accessibility: labels, keyboard, focus, axe clean

---

## 15. Exceptions and Change Control

- A deviation from a **MUST** needs a decision-log row in `architecture.md` §20.2 with owner, reason and expiry.
- Security rules (Sections 3 to 5) have **no** deadline exceptions.
- After the Nov 8, 6 pm freeze: bug fixes only, each with a one-line note in the decision log.
- This file changes by PR, reviewed by the frontend lead and the gateway owner (the schema owner).

*End of document.*
