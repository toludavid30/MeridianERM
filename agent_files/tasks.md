# Frontend Build Plan and Prompts: Meridian ERM Suite (React SPA)

**Step-by-step task list with paste-ready build prompts for `apps/web`, from empty folder to tagged release.**

| Field | Value |
|---|---|
| Version | 1.0 |
| Date | November 1, 2026 |
| Target machine | Windows 11 Pro, PowerShell, Node v22.14.0, npm (package manager of record), bun (optional runner) |
| Inputs | `agent_files/prd.md`, `agent_files/architecture.md`, `agent_files/product_design.md`, `agent_files/landing_page_design.md`, `agent_files/rules.md` |
| Audience | The frontend lead, driving Codex / GitHub Copilot |
| Hard dates | Cut line Nov 6 (end of day) · Freeze Nov 8, 6 pm · Submit Nov 9 · Deadline Nov 10, 5:00 pm EST |

---

## 0. Read This First

### 0.1 How the plan works

- Tasks are numbered `T01` to `T31`, in build order. Each has **Steps**, a **Prompt** (paste into Codex or Copilot chat), a **Verify** list and **Done when**.
- Commands are PowerShell, run from the repo root (`meridian\`) unless a step says otherwise.
- **One prompt = one task = one commit.** Review the diff, run `npm run verify` (T05), commit, then move on.
- **Authority order when documents disagree:** `rules.md` (security) beats `prd.md`/`architecture.md`, which beat `product_design.md`/`landing_page_design.md` (visuals), which beat this plan. If two documents conflict, the agent must stop and ask rather than guess.
- **Missing detail:** if a contract field, endpoint or visual spec is absent from the five files, the agent must say so and propose an addition to `packages/contracts` (rules VAL-2). It must not invent shapes.
- **Ponytail is active:** smallest complete change, reuse before writing, no new dependency without a note, and every prompt result ends with "what was skipped / not checked / risk".

### 0.2 The "database connection" question, answered up front

The frontend **never connects to PostgreSQL, MongoDB, RabbitMQ or the engine** (architecture §3.3, rules §2). Those connections belong to the gateway and engine. The browser's only connections are:

| # | Connection | Dev path | Production path | Where built |
|---|---|---|---|---|
| 1 | REST to the gateway, `/api/v1/*` | Vite proxy `/api` → `http://127.0.0.1:3000` | Caddy `/api/*` → `gateway:3000` | T06, T08 |
| 2 | WebSocket, `/ws?ticket=<single-use>` | Vite proxy `/ws` (`ws: true`) | Caddy `/ws` → `gateway:3000` | T12 |
| 3 | Readiness, `GET /api/v1/ready` (`engineOnline`) | same as 1 | same as 1 | T11 |
| 4 | Databases, broker, engine | **none** | **none** | n/a |
| 5 | Third parties (fonts, CDNs, analytics) | **none** (CSP `connect-src 'self'`) | **none** | n/a |

So "connecting the frontend to the database" means: start the backend stack (T06), proxy to the gateway (T06), and talk to it through one API client (T08), one auth store (T09), one readiness hook (T11) and one live client (T12). Assumption: `/ready` is reachable at `/api/v1/ready`, because the Caddyfile only proxies `/api/*` and `/ws`. If the gateway exposes it elsewhere, adjust T11 and the Caddyfile together.

### 0.3 Package manager policy (npm + bun)

- **npm is canonical.** `package-lock.json` is committed; installs use `npm ci` (rules §3.5); `npm audit` gates CI.
- **bun is optional and only a script runner:** `bun run <script>` and `bunx <tool>` are fine. **Never** run `bun install` or `bun add` (creates a second lockfile and skips the audit path). **Never** run `bun test`: it is bun's own runner, not Vitest. Use `npm run test`.

### 0.4 Task overview and schedule

| Task | What | Pri | Target |
|---|---|---|---|
| T01 | Windows toolchain check | P0 | Sun Nov 1 |
| T02 | Agent instruction files | P0 | Nov 1 |
| T03 | Workspace and app initialization | P0 | Nov 1 |
| T04 | Install packages | P0 | Nov 1 |
| T05 | Project configuration (TS, Vite, Tailwind, ESLint, Vitest, Playwright) | P0 | Nov 1 |
| T06 | Local backend stack and gateway proxy (the connections) | P0 | Nov 1 |
| T07 | Consume `@meridian/contracts` | P0 | Nov 1 |
| T08 | API client | P0 | Mon Nov 2 |
| T09 | Auth store, login, judge demo | P0 | Nov 2 |
| T10 | Query client and scoped keys | P0 | Nov 2 |
| T11 | Readiness and degraded banner | P0 | Nov 2 |
| T12 | LiveClient (WebSocket) and live store | P0 | Nov 2 |
| T13 | Theme, shell, router, ID guards, limitations layout | P0 | Tue Nov 3 |
| T14 | Form field primitive | P0 | Nov 3 |
| T15 | Chart components | P0 | Nov 3 |
| T16 | Landing page and judge-demo entry | P0 | Nov 3 |
| T17 | Executive Overview | P0 | Wed Nov 4 (G2) |
| T18 | Scenarios list and Builder | P0 | Thu Nov 5 |
| T19 | Run launcher and Run Monitor | P0 | Nov 4 |
| T20 | Supply Chain screen | P0 | Nov 5 |
| T21 | Compare screen | P0 | Fri Nov 6 |
| T22 | Data & Methods screen | P0 | Nov 6 |
| T23 | Energy and Market screens | P1 | Sat Nov 7 (only if past cut line) |
| T24 | Tornado, export, decision panel extras | P1 | Nov 7 (only if past cut line) |
| T25 | Security sweep | P0 | Nov 7 |
| T26 | Accessibility pass | P0 | Nov 7 |
| T27 | Production build and CSP verification | P0 | Nov 7 |
| T28 | Test completion and E2E | P0 | Nov 7 |
| T29 | CI workflow | P0 | Sun Nov 8 |
| T30 | Deploy the static build | P0 | Nov 8 |
| T31 | Freeze and release tag | P0 | Nov 8, 6 pm |

---

## Phase A: Environment and Initialization

### T01. Windows toolchain check

**Steps**

```powershell
node -v          # must print v22.14.0
npm -v
git --version
bun --version    # optional; if missing and wanted: npm install -g bun
docker --version # needed only for T06 (Docker Desktop, WSL2 backend)
```

1. If Node is not 22.14.0, use nvm-windows: `nvm install 22.14.0` then `nvm use 22.14.0`.
2. Git line endings (avoid CRLF noise and broken shell scripts):

```powershell
git config --global core.autocrlf false
```

3. Only if PowerShell refuses to run `npm` ("running scripts is disabled"): `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
4. Use `curl.exe` (not `curl`) in PowerShell; `curl` is an alias for `Invoke-WebRequest`.

**Verify:** `node -v` prints `v22.14.0`. **Done when:** every command above runs.

---

### T02. Agent instruction files (so every prompt stays short)

Codex reads `AGENTS.md`; Copilot reads `.github/copilot-instructions.md`. Putting the rules there means each task prompt does not repeat them.

**Steps**

1. Confirm the five files exist: `Get-ChildItem agent_files`.
2. Create `AGENTS.md` at the repo root and `.github\copilot-instructions.md` with the same body:

```markdown
# Agent instructions: Meridian frontend (apps/web)

Before any change, read agent_files/rules.md (binding), then the parts of
agent_files/prd.md, architecture.md, product_design.md and landing_page_design.md that the task names.

- rules.md MUST / MUST NOT items are merge-blocking. Security rules beat design and deadlines.
- Ponytail: smallest complete change. Reuse existing code, platform features, installed deps.
  No new dependency, wrapper, option or "for later" code without being asked. Never cut validation,
  error handling, security or accessibility.
- The frontend never talks to databases, the broker or the engine. Only same-origin /api/v1 and /ws,
  and only through src/lib/api-client.ts and src/lib/live-client.ts.
- Every form, route param, query param, storage read, API response and WebSocket frame is parsed
  with a Zod schema from @meridian/contracts (safeParse, strict). Never copy or fork schemas.
- No risk math in the browser except src/lib/quantile-interp.ts.
- Package manager is npm only. Never run bun install / bun add / bun test.
- Environment is Windows 11 + PowerShell. Scripts must be cross-platform (no rm -rf, no bash-only syntax).
- If a contract field, endpoint or design detail is missing, say so. Do not invent it.
- Finish every task with one or two lines: what you skipped or did not check, and any risk.
```

3. Commit both files.

**Done when:** both files exist and are committed.

---

### T03. Workspace and app initialization

**Steps**

1. If the repo root has no `package.json` yet (the gateway owner may have created it; if so, only add what is missing):

```powershell
cd meridian
npm init -y
```

2. Edit the root `package.json` to contain:

```json
{
  "name": "meridian",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "engines": { "node": ">=22.12 <23" }
}
```

3. Create root files:

```powershell
Set-Content .node-version "22.14.0"
Set-Content .npmrc "save-exact=true`nengine-strict=true`nignore-scripts=true`naudit-level=high"
Set-Content .gitattributes "* text=auto eol=lf"
```

   `ignore-scripts=true` blocks dependency install scripts (rules §3.5). If a package truly needs one, review it and run it by hand. Playwright browsers are installed explicitly in T04.

4. Scaffold the app (answer "No" to any experimental bundler and "No" to start now):

```powershell
npm create vite@latest apps/web -- --template react-ts
```

   If the newest `create-vite` requires a Node newer than 22.14.0, pin an older one: `npm create vite@<version> ...`.

5. Remove template clutter:

```powershell
Remove-Item apps\web\src\App.css, apps\web\public\vite.svg -ErrorAction SilentlyContinue
Remove-Item apps\web\src\assets -Recurse -Force -ErrorAction SilentlyContinue
```

6. `.gitignore` must include `node_modules`, `dist`, `.env`, `.env.local`, `*.local`, `playwright-report`, `test-results`.
7. Create the folder skeleton from architecture §5.7:

```powershell
$d = "app","features\overview","features\scenario-builder","features\runs","features\supply","features\compare","features\methods","features\energy","features\market","components\charts","components\kpi","components\badges","components\tables","lib","stores","theme","types"
$d | ForEach-Object { New-Item -ItemType Directory -Force "apps\web\src\$_" | Out-Null }
```

**Verify:** `git status` shows the new files; `.env` is ignored. **Done when:** the folder tree matches architecture §5.7.

---

### T04. Install packages

React **must be 18** (architecture §5.1); the Vite template ships a newer major, so pin it first.

**Step 1: React 18**

```powershell
npm install --workspace apps/web react@18 react-dom@18
npm install --workspace apps/web --save-dev @types/react@18 @types/react-dom@18
```

**Step 2: runtime dependencies**

```powershell
npm install --workspace apps/web react-router-dom @tanstack/react-query zustand react-hook-form @hookform/resolvers zod chart.js react-chartjs-2
```

**Step 3: contracts (workspace link, same `zod` as the gateway)**

Add `"@meridian/contracts": "*"` to `apps/web/package.json` dependencies, then:

```powershell
npm install
npm ls zod        # MUST show a single version, deduped across apps/web and packages/contracts
```

**Step 4: styling, tests, lint, types**

```powershell
npm install --workspace apps/web --save-dev tailwindcss @tailwindcss/vite
npm install --workspace apps/web --save-dev vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom msw
npm install --workspace apps/web --save-dev @playwright/test @axe-core/playwright
npm install --workspace apps/web --save-dev eslint @eslint/js typescript-eslint globals eslint-plugin-react eslint-plugin-react-hooks eslint-plugin-jsx-a11y eslint-plugin-import-x eslint-config-prettier prettier
npm install --workspace apps/web --save-dev @types/node
cd apps\web
npx playwright install chromium
cd ..\..
```

**Step 5 (P1 only, after the Nov 6 cut line):**

```powershell
npm install --workspace apps/web d3
npm install --workspace apps/web --save-dev @types/d3
```

**Package justification (rules §1.1 step 4: nothing here replaces "a few lines")**

| Package | Why it is needed | Source requirement |
|---|---|---|
| `react@18`, `react-dom@18` | UI | architecture §5.1 |
| `react-router-dom` | Routes, loaders, guards | architecture §5.5 |
| `@tanstack/react-query` | Server state, immutable results cache | architecture §5.2 |
| `zustand` | Live run progress only | architecture §5.2 |
| `react-hook-form`, `@hookform/resolvers` | Forms with `zodResolver` | rules §4.2 |
| `zod` | Schemas; **same version as contracts** | rules §4.1 |
| `chart.js`, `react-chartjs-2` | Canvas charts; the wrapper saves lifecycle boilerplate (decision logged; drop it if it blocks a11y or CSP) | architecture §5.4 |
| `tailwindcss`, `@tailwindcss/vite` | Styling without a PostCSS config | architecture §5.1 |
| `vitest`, `jsdom`, Testing Library, `msw` | Unit/component tests and API mocking (also usable for dev before the gateway is ready) | rules §12 |
| `@playwright/test`, `@axe-core/playwright` | E2E and accessibility scan | rules §11.1 |
| ESLint set, `prettier` | Enforcement of rules §12 | rules §12 |
| `d3` (P1) | Network graph only, lazy-loaded | architecture §5.1 |

**Verify**

```powershell
npm ls --workspace apps/web --depth=0
npm audit --audit-level=high
```

**Done when:** `npm ls zod` shows one version and `npm audit` reports no high-severity issues.

---

### T05. Project configuration

**Steps**

1. Add scripts to `apps/web/package.json`:

```json
"scripts": {
  "dev": "vite",
  "build": "tsc -b && vite build",
  "preview": "vite preview",
  "lint": "eslint .",
  "typecheck": "tsc -b --noEmit",
  "test": "vitest run",
  "test:e2e": "playwright test",
  "audit": "npm audit --audit-level=high",
  "verify": "npm run lint && npm run typecheck && npm run test"
}
```

2. Add to the root `package.json` a convenience script: `"web:verify": "npm run verify --workspace apps/web"`.
3. Use this `apps/web/vite.config.ts` as the base. It is also the dev-time connection to the gateway:

```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const gateway = process.env.GATEWAY_DEV_URL ?? 'http://127.0.0.1:3000'; // not VITE_*: stays out of the bundle
const proxy = {
  '/api': { target: gateway, changeOrigin: false },
  '/ws': { target: gateway, ws: true },
};
const csp = "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  preview: {
    host: '127.0.0.1', port: 4173, strictPort: true, proxy,
    headers: {
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  },
  build: { sourcemap: false, target: 'es2022' },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'], globals: false },
});
```

   Dev (`vite`) uses inline HMR scripts, so **CSP is verified only on `preview` / the production build** (T27).

4. Remaining config, delegated to the prompt below.

**Prompt**

```text
Configure apps/web per agent_files/rules.md §9.1, §12 and agent_files/architecture.md §5.1/§5.7.
Keep the vite.config.ts that already exists; do not change its proxy or preview headers.
Do:
1. tsconfig.app.json: strict, noUncheckedIndexedAccess, noImplicitOverride, path alias "@/*" -> "src/*".
2. eslint.config.js (flat config): typescript-eslint strict, react, react-hooks, jsx-a11y recommended,
   import-x no-cycle, eslint-config-prettier last. Errors for: react/no-danger, no-eval, no-implied-eval,
   no-new-func; no-restricted-syntax for assignments to .innerHTML/.outerHTML and for document.write;
   no-restricted-globals for `fetch` EXCEPT in src/lib/api-client.ts (override); no-restricted-syntax
   banning localStorage usage; ban `any`, @ts-ignore and non-null assertions.
3. .prettierrc (repo style), src/test-setup.ts (jest-dom matchers + MSW server start/stop with
   onUnhandledRequest: 'error'), playwright.config.ts (baseURL http://127.0.0.1:4173, webServer = build+preview,
   chromium only), .env.example (only non-secret VITE_APP_VERSION and GATEWAY_DEV_URL as a comment).
4. src/theme/tokens.css with `@import "tailwindcss";` only for now.
5. Replace the template App/main with a minimal "Meridian" placeholder so the app builds.
Do not add dependencies. Make `npm run verify` pass. Add one tiny test proving the setup runs.
```

**Verify:** `npm run web:verify` is green; `npm run build --workspace apps/web` succeeds. **Done when:** verify and build pass.

---

### T06. Local backend stack and gateway proxy (the connections)

The gateway owner owns `infra/`; the frontend lead needs it running locally. Only Caddy publishes ports in production, so dev needs a **local-only** override that exposes the gateway on loopback.

**Steps**

1. Docker Desktop running (WSL2 backend). Create `infra\docker-compose.dev.yml` (never deployed):

```yaml
services:
  gateway:
    ports: ["127.0.0.1:3000:3000"]
```

2. Env file for compose (the gateway owner provides `infra\.env.example`):

```powershell
Copy-Item infra\.env.example infra\.env   # then fill dev-only values; .env stays git-ignored
```

3. Start the stack and wait for healthy:

```powershell
docker compose -f infra/docker-compose.yml -f infra/docker-compose.dev.yml up -d --build
docker compose -f infra/docker-compose.yml -f infra/docker-compose.dev.yml ps
curl.exe -s http://127.0.0.1:3000/health
curl.exe -s http://127.0.0.1:3000/api/v1/ready
```

4. Start the frontend and confirm the proxy path works end to end:

```powershell
npm run dev --workspace apps/web
# then, in another terminal:
curl.exe -s http://127.0.0.1:5173/api/v1/ready
```

5. **If the gateway is not ready yet** (it is due Nov 4, gate G2): continue with MSW handlers built from `packages/contracts/fixtures`, used by tests and an opt-in dev mode. Do not hard-code fake data into components.

**Verify:** the last `curl.exe` returns the same JSON as the direct gateway call. **Done when:** the browser origin `http://127.0.0.1:5173` reaches the gateway through the proxy.

---

### T07. Consume `@meridian/contracts`

**Prompt**

```text
Wire apps/web to packages/contracts per agent_files/architecture.md §12 and agent_files/rules.md VAL-2/VAL-3.
1. Confirm @meridian/contracts resolves from apps/web and `npm ls zod` shows one version.
2. Create src/types/index.ts re-exporting z.infer types for: auth (login, register, session/me), scenario and
   scenario version config, run (status, summary), run results, compare result, ready/health, error envelope
   and error codes, WebSocket event union, data sources/quality/calibration, assumptions.
3. List every schema the frontend needs per agent_files/prd.md §10 that is MISSING from contracts. Do not
   write them in apps/web. Output them as a short list "contracts to add" for the gateway owner.
No new dependencies. Add one test that parses a valid and an invalid fixture for the error envelope.
```

**Verify:** `npm run web:verify`. **Done when:** types compile and the "contracts to add" list is sent to the gateway owner.

---

## Phase B: Connections and Core Plumbing

### T08. API client (the only `fetch` caller)

**Prompt**

```text
Implement src/lib/api-client.ts per agent_files/rules.md §3.2, §4.5, §6 and IDOR-1..5.
Requirements:
- This is the ONLY file that calls fetch. Base path /api/v1, relative URLs only.
- Helpers: apiGet(path, resSchema), apiPost(path, reqSchema, body, resSchema), apiPut, apiDelete.
  Request bodies are parsed with the .strict() schema first and sent as JSON.stringify(parsed.data).
- Path building: a seg() helper that throws unless a segment matches /^[A-Za-z0-9_-]+$/ and applies
  encodeURIComponent. Never concatenate raw strings into paths. Query via URLSearchParams.
- Token: read from an injected getter (avoid import cycles with the auth store); attach Authorization: Bearer.
  Never log it. Add X-Request-ID using crypto.randomUUID().
- 10 s timeout through AbortController, merged with the caller's AbortSignal.
- Responses: safeParse with the contract schema; failure becomes ApiError with code 'BAD_RESPONSE'.
- Errors: parse the {error:{code,message,details?}} envelope into ApiError {status, code, message}. NEVER surface
  `details` or raw server text to the UI. 403 and 404 must produce the identical ApiError kind 'unavailable'.
  401 calls a registered onUnauthorized callback. 429 exposes retryAfterSeconds. 503 and network errors are typed.
- Retries: one retry for idempotent GET on network failure only. Never retry POST/PUT/DELETE.
- Add a shortcut comment if you skip anything.
Tests (MSW): 401 callback fires; 403 and 404 are indistinguishable; 429 retryAfter; bad response shape; body
with an extra field is rejected before sending; seg() rejects '../x' and 'a/b'; POST is not retried.
Also run the ESLint no-restricted-globals check to confirm fetch is blocked elsewhere.
```

**Verify:** tests green; a deliberate `fetch(` in another file fails lint. **Done when:** all server calls can go through this module.

---

### T09. Auth store, login, register, judge demo

**Prompt**

```text
Implement auth per agent_files/rules.md §3.2, IDOR-7, IDOR-12, §4.2 and agent_files/prd.md FR-AUTH-01/02.
Files: src/stores/auth.ts, src/lib/auth.ts, src/lib/safe-return-to.ts, src/features/auth/{LoginForm,RegisterForm}.tsx.
- Token held in memory with a sessionStorage mirror (key 'meridian.session'). Reads use safeParse in try/catch.
  No localStorage, no cookies, no token in URLs, never decode the JWT for authorization decisions.
- lib/auth.ts: login, register, judgeDemo (POST /auth/judge-demo), me (GET /auth/me), logout.
  logout() and the 401 callback both call resetClientState() (defined in T10; create a stub if needed):
  clear the token, clear TanStack Query cache, reset every Zustand store, route to '/'.
- safeReturnTo(): accept only a same-origin relative path that starts with a single '/' (reject '//', schemes,
  backslashes, encoded variants); otherwise return '/'. Unit-test with '//evil.com', '/\\evil.com',
  'https://evil.com', 'javascript:alert(1)', '/overview/r_x'.
- Forms: react-hook-form + zodResolver with contract schemas (.strict()). Email trimmed/lowercased, <=254 chars;
  password 12..128 chars; autoComplete current-password/new-password; type=password; submit disabled while pending;
  errors tied to fields via aria-invalid/aria-describedby; never store the password outside the form.
- RequireAuth route wrapper that redirects to '/' (never echoing user input).
Use product_design.md for visuals. Tests: login success/failure, session survives refresh via the mirror,
tampered sessionStorage value is ignored, logout clears everything.
```

**Verify:** login and judge demo work against the real gateway (T06). **Done when:** a refresh keeps the session, and logout leaves no cached user data.

---

### T10. Query client and scoped keys

**Prompt**

```text
Create src/app/query-client.ts and src/lib/query-keys.ts per agent_files/architecture.md §5.2 and rules IDOR-7.
- queryKeys factory: every user-scoped key REQUIRES userId as its first argument, e.g. runs(userId),
  run(userId, runId), results(userId, runId), scenarios(userId), compare(userId, ids). Template runs may use a
  shared 'template' scope only if the API marks them is_template.
- Defaults: results queries staleTime Infinity; entities short stale time; no retry on 4xx; at most one retry
  for network errors; mutations never retry; refetchOnWindowFocus off for results.
- Export resetClientState(): queryClient.clear() + reset all Zustand stores (live-runs, auth). Wire it into
  the T09 logout and 401 paths.
Test: after resetClientState, previously cached run data for user A is not readable when user B logs in.
```

**Done when:** the test proves no cross-identity cache reuse.

---

### T11. Readiness and degraded banner

**Prompt**

```text
Implement degraded mode per agent_files/architecture.md §5.6, agent_files/prd.md FR-UI-09 and NFR-REL-02.
- src/lib/ready.ts + hook useReady(): poll GET /api/v1/ready every 10 s (refetchInterval, paused when the tab is
  hidden) with the contract schema. A failed/unreachable /ready counts as 'service unreachable'.
- DegradedBanner (role='status'): engineOnline=false -> "Live simulation is unavailable; showing precomputed
  results." Unreachable -> a distinct plain message. Banner appears within 30 s of the engine stopping.
- useCanRun(): false when engineOnline is false or unreachable. Run buttons use it and show why they are disabled.
- Template runs stay viewable in every degraded state.
Tests (MSW): engineOnline false shows the banner and disables the Run button; recovery removes the banner;
a 500 from /ready shows the unreachable message.
```

**Verify (manual):** `docker compose stop engine` → banner within 30 s → `start engine` → banner clears. **Done when:** the manual check passes.

---

### T12. LiveClient (WebSocket) and live store

**Prompt**

```text
Implement the live connection per agent_files/architecture.md §5.3, §6.6 and agent_files/rules.md §8, §4.5, IDOR-8.
Files: src/lib/live-client.ts, src/stores/live-runs.ts, tests.
- Connect: POST /ws-ticket (via api-client) then new WebSocket(`${wsOrigin}/ws?ticket=${encodeURIComponent(t)}`)
  where wsOrigin is derived from window.location (wss on https). Fresh ticket on EVERY (re)connect; never store
  or reuse a ticket.
- Reconnect: exponential backoff 0.5 s -> 8 s with jitter. Browsers cannot observe protocol pings, so add a
  silence watchdog (no frame for 60 s -> close and reconnect) with `// shortcut:` note. Do not invent a client
  ping message unless contracts define one.
- Every frame: ignore if larger than 16 KB; JSON.parse in try/catch; safeParse against the contract event union;
  drop malformed frames (count them); ignore events whose runId is not registered (registerRun() is called when
  the user starts a run or loads a run list); ignore duplicate/stale seq per run; ignore progress for runs that are
  already terminal.
- Store (Zustand, keyed by runId): latest progress snapshot plus a downsampled convergence trace (cap ~200
  points); cleared on completion. Components must use selectors.
- Terminal events (completed/failed/cancelled): invalidate the run query and fetch results (do not copy server
  data into Zustand).
- On every (re)connect: refetch GET /runs/:id for each active run (resync).
- Fallback: while the socket is down, poll GET /runs/:id every 2 s for ACTIVE runs only; stop when the run is
  terminal or the tab is hidden. Expose connection state for a banner.
Tests with a fake WebSocket: duplicate seq, stale seq, unknown runId, malformed JSON, oversized frame, progress
after completed, reconnect fetches a new ticket and resyncs.
```

**Verify (manual):** start a run, kill the gateway container, restart it: progress resumes via resync. **Done when:** all listed tests pass.

---

## Phase C: Foundation UI

### T13. Theme, shell, router, ID guards, limitations layout

**Prompt**

```text
Build the app foundation. Read agent_files/product_design.md for tokens/layout and
agent_files/architecture.md §5.5 for routes; rules.md §2, §3.1, §9, §13.
1. src/theme/tokens.css (design tokens as CSS variables + Tailwind theme) and src/theme/palette.ts
   (colorblind-safe chart palette; the ONLY place chart colors are defined).
2. src/lib/ids.ts: RunIdSchema (/^r_[0-9A-HJKMNP-TV-Z]{26}$/), NumericIdSchema (digit string /^[1-9]\d{0,17}$/,
   kept as a STRING, never Number), parseIdsParam(raw): split, dedupe, cap at 3, validate each, return
   {ids} or {error}. Unit-test valid ULID, lowercase, too long, '../', '//evil.com', empty, duplicates.
3. Router (react-router-dom createBrowserRouter) with the routes from architecture §5.5. React.lazy ONLY for
   energy, market and the network graph. Route loaders/guards validate :runId/:id with ids.ts BEFORE any query
   fires; invalid -> redirect to '/' with no input echoed.
4. App shell: nav, DegradedBanner (T11), connection banner (T12), RequireAuth where needed.
5. UnavailableState (used for 403 AND 404 identically), ErrorBoundary (generic message + request id; never a
   stack trace), NotFound.
6. ResultsLayout: the ONLY wrapper allowed for results screens; it always renders LimitationsBanner
   ("Illustrative company; outputs are model estimates, not advice"), non-dismissible. Add a test that fails if a
   results route renders without the banner.
No new dependencies. Keep each component small; do not build a design-system abstraction.
```

**Done when:** every route renders a placeholder inside the shell, invalid IDs redirect safely, and the banner test passes.

---

### T14. Form field primitive

**Prompt**

```text
Create ONE small component src/components/FormField.tsx used by every form (Ponytail: no form library wrapper
beyond this). Props: id, label, error?, hint?, children (the input). It renders a visible <label htmlFor>, wires
aria-invalid/aria-describedby, and announces errors with role='alert'. Also export NumberInput behaviors only if
three forms need them; otherwise use native <input type='number' min max step inputMode>.
Refactor LoginForm/RegisterForm (T09) to use it. Test: error text is linked to the input and announced.
```

**Done when:** both auth forms use it and the a11y test passes.

---

### T15. Chart components

**Prompt**

```text
Build the reusable charts per agent_files/architecture.md §5.4 and rules.md §10, using Chart.js (+ react-chartjs-2),
registering only the needed Chart.js components. Components in src/components/charts: HistogramChart (with VaR95/
VaR99 vertical lines), FanChart, ContributionBar, ConvergenceLine. (HeatmapMatrix and NetworkGraph are P1: do not
build now.)
Every chart: typed props; consumes BINNED data only (edges/counts, percentile bands), never raw sample arrays;
required axis titles with units; required `signConvention` caption prop (loss positive, earnings impact negative);
colors only from theme/palette.ts; plain-string tooltips (no HTML); a data-table toggle that renders the same
data in an accessible <table>; an optional assumption/data badge slot.
Colors must not be the only carrier of meaning (use labels or dash patterns for VaR lines).
Tests: renders with fixture data, toggling the table shows the same numbers, missing axis title fails typecheck.
```

**Done when:** each chart renders from contract fixtures and the data-table toggle works.

---

### T16. Landing page and judge-demo entry

**Prompt**

```text
Build route '/' strictly from agent_files/landing_page_design.md (layout, copy, visuals). Read
agent_files/prd.md FR-AUTH-02 and agent_files/architecture.md §10.5.
- One primary button "Open live demo": calls judgeDemo() (T09), then navigates to the Executive Overview of the
  template baseline run. Landing -> populated Overview must be <= 2 clicks, no signup. If the judge-demo response
  does not include the template baseline run ID, say so and list the contract addition needed; do not guess an ID.
- Link to /methods and to login. Show the DegradedBanner state gracefully (the demo entry must still work with
  the engine offline because template results need no engine).
- No third-party fonts/scripts/images from other origins. Fonts must be self-hosted if the design requires any.
- Pending/error states for the button; disable while pending; 429 shows retry-after.
Test (MSW): click -> token stored -> navigation to /overview/<validated runId>; failure shows a message.
```

**Done when:** a cold visit reaches the Overview in two clicks against the real gateway.

---

## Phase D: P0 Feature Screens

### T17. Executive Overview

**Prompt**

```text
Build /overview/:runId? per agent_files/product_design.md and agent_files/prd.md FR-UI-02, §11.2; wrap in
ResultsLayout (T13). Data: run + results queries (staleTime Infinity, keys from T10), schemas from contracts.
- Hero KPI tiles: VaR95, VaR99, CVaR95, P(earnings miss), each with its 95% CI where results provide it. Never a
  point estimate without its interval or distribution.
- HistogramChart with VaR lines, ContributionBar by module (supply, energy, market).
- Summary sentence built by a PURE function buildSummary(results) -> React nodes/text (no HTML strings). It must
  derive every number from results, formatted with Intl via src/lib/format.ts. Test that the sentence numbers equal
  the KPI values.
- Provenance (snapshot, engine version, seed, assumption IDs) shown; each number links to /methods anchors.
- No :runId -> show the latest template baseline run. Loading, empty, error (UnavailableState) states.
- Currency and 'per quarter' on axes; sign convention stated.
Do not add risk math. Do not duplicate the chart components.
```

**Done when:** the Overview renders the seeded template run with all required elements, and the summary test passes.

---

### T18. Scenarios list and Builder

**Prompt**

```text
Build /scenarios and /scenarios/:id per agent_files/prd.md §6.3 (FR-SCN-01..05), agent_files/product_design.md and
rules.md §4. Forms use react-hook-form + zodResolver with contract schemas (.strict()); never send
userId/ownerId/role/isTemplate.
- List: scenarios, clone, open. Template scenarios and demo-role users get no entity/template edit controls (the
  server still enforces).
- Builder groups: supply (disruption probability/severity per supplier or region), linkage (copula loadings
  0..0.8), energy stress, market volatility multipliers, iterations (1000..100000; demo <= 20000), seed (decimal
  string, never a JS number), mitigations (P0: dual_source, buffer days; P1 expedite and hedge are hidden).
- Bounds per rules §4.3. Cross-field rule min <= mode <= max via .refine in the contract schema (list it as a
  contract addition if missing). Assumption values show the Assumption badge.
- Saving calls PUT /scenarios/:id and navigates to the NEW version; old runs keep their version.
- Presets: Baseline and Port strike (P0) load in one click.
- RunLauncher is T19; leave a clearly named slot.
Tests: out-of-range value shows a field error; extra field rejected; seed precision preserved (2^63-1 round trip).
```

**Done when:** a scenario can be created, edited into a new version, cloned and loaded from a preset.

---

### T19. Run launcher and Run Monitor

**Prompt**

```text
Build RunLauncher and /runs/:id/monitor per agent_files/prd.md FR-SIM-01/03/05, FR-UI-03, FR-UI-09 and
architecture.md §5.3, §6.4; rules §3.1, §4, §8.
RunLauncher(scenarioVersionId): validated form (iterations, optional seed), POST /runs via api-client, NEVER
auto-retried, button disabled while pending and when !useCanRun(). Map 429 (retry-after), 503 (queue cap/publish
failed), SNAPSHOT_NOT_READY and INVALID_CONFIG to plain messages from the closed error-code set. On 202: call
registerRun(runId) and navigate to the monitor.
Monitor: validate :runId first; show status from GET /runs/:id; progress with the native <progress> element, iters/
sec, ConvergenceLine from the live store; Cancel button (POST /runs/:id/cancel; handle 409 as 'already finished');
on terminal events fetch results and navigate to /overview/:runId. Failed runs show error code + plain-language
explanation and keep the scenario editable. Updates >= 2/s but components subscribe through selectors.
Tests: double-click does not create two runs; cancel flow; failed run message; terminal event navigates.
```

**Verify (manual, G2 target Nov 4):** start a 10,000-iteration run, see live progress, completion and navigation. **Done when:** that manual flow works end to end.

---

### T20. Supply Chain screen

**Prompt**

```text
Build /supply/:runId per agent_files/prd.md FR-SC-04/05 and agent_files/product_design.md; wrap in ResultsLayout.
- Sortable per-order table (P on-time, expected delay, P50/P90/P95/P99, tail risk) with real <button> sort headers
  and aria-sort. Data from results.perOrder only.
- Recommended release date: slider for target on-time probability (default 95%), clamped to [0.5, 0.999]. Implement
  src/lib/quantile-interp.ts: linear interpolation between the stored quantiles, clamp outside the stored range
  and say so in the UI; add `// shortcut: linear between stored quantiles, upgrade if the engine stores more levels`.
  Release date = deadline minus interpolated lead-time quantile. This is the ONLY allowed client-side derivation.
- Lead-time distribution chart from calibration/results bins using the shared chart components.
- Network graph is P1: do not build.
Tests for quantile-interp: interior, exact knots, below min, above max, missing level, NaN input rejected.
```

**Done when:** moving the slider updates dates instantly with no network call.

---

### T21. Compare screen

**Prompt**

```text
Build /compare per agent_files/prd.md FR-UI-04, FR-SCN-05 and rules IDOR-6.
- Selection state lives in ?ids=a,b,c, parsed ONLY with parseIdsParam (2..3 valid run IDs). Invalid or a single
  ID shows a selection prompt, not an error that echoes input.
- Fetch GET /runs/compare?ids=... (summaries + histogram bins only; never full samples). A server 403/404 for any
  ID shows the same UnavailableState for the whole comparison and does not say which ID failed.
- Overlaid histograms (shared bin edges; if edges differ, show a clear error and list 'contract: common bin edges'
  as a gateway requirement instead of rebinning on the client), delta table (ΔVaR95/99, ΔCVaR), named mitigation
  deltas, ResultsLayout.
- Run picker lists the user's runs from GET /runs; selecting updates the URL (deep-linkable).
Tests: duplicate IDs deduped, 4 IDs capped/rejected, malformed ID rejected without an API call.
```

**Done when:** a mitigated vs baseline comparison shows named deltas in currency.

---

### T22. Data & Methods screen

**Prompt**

```text
Build /methods per agent_files/prd.md FR-UI-05, FR-DATA-06/07, §7.8 and agent_files/product_design.md; wrap in
ResultsLayout. Data: GET /data/sources, /data/quality, /data/calibration, /assumptions (contract schemas).
- Sources and licenses table. Source/license URLs are links ONLY when new URL(x).protocol === 'https:' (plain text
  otherwise); external links use rel='noopener noreferrer'.
- Pipeline diagram with row counts in/out and rejects by reason from dq_reports; before/after cleaning stats.
- Calibration: per-group fit plot (histogram + fitted PDF) and QQ plot using the shared chart components.
- Assumption registry table with the Assumption badge, rationale and source rendered as TEXT; JSON export via the
  API if it provides one, otherwise a Blob download (verify it works under the CSP in T27).
- Validation results (coverage, backtest, convergence, reproducibility), limitations list, and the lineage chain
  run -> scenario version + snapshot + engine version + seed.
- Anchor IDs so Overview numbers can deep-link to the right method.
All strings from the API are rendered as React text. Add a test that a 'javascript:' source URL renders as plain text.
```

**Done when:** every Overview number can link to its method section.

---

## Phase E: P1 (start only after the Nov 6 cut-line review)

### T23. Energy and Market screens

**Install first:** T04 Step 5 (`d3`) only if the network graph is also in scope.

**Prompt**

```text
Build /energy/:runId and /market/:runId per agent_files/prd.md §6.6/§11.1 and agent_files/product_design.md,
lazy-loaded, inside ResultsLayout. Energy: quarterly cost-multiplier distribution and net-load percentiles
(results slices only; the 72-hour forecast is P2, do not build). Market: factor fan charts (FanChart) and a
HeatmapMatrix correlation heatmap (new shared component with data-table toggle, palette from theme). Binned data
only. Reuse existing components; add nothing else. If a results slice is absent from contracts, list it as a
contract addition.
```

**Done when:** both screens work from template results, or are cut and listed on the roadmap slide.

### T24. Tornado, export, decision-panel extras

**Prompt**

```text
Add the P1 extras that survived the cut line, smallest first: (1) Export buttons calling
GET /runs/:id/export?format=json|csv (server-generated; client only triggers a download of the response; if you
ever build CSV client-side, apply the formula-injection prefix from rules XSS-9); (2) tornado bar chart of top-10
ΔVaR95 drivers from the gateway's batch results; (3) expedite/hedge mitigation toggles in the Builder. Skip any item
whose contract is missing and list it. No new dependencies.
```

**Done when:** only items that work on the deployed environment remain; the rest move to the roadmap.

---

## Phase F: Quality, Security and Release

### T25. Security sweep

**Prompt**

```text
Audit apps/web against agent_files/rules.md §3 to §6 and §14 (security items). Do not add features. For each rule,
report PASS/FAIL with file:line evidence, then fix FAILs with minimal diffs.
Check at least: (a) grep for dangerouslySetInnerHTML, innerHTML, outerHTML, insertAdjacentHTML, document.write,
eval, new Function, localStorage, console.log of tokens; (b) every fetch is in api-client.ts; (c) every route param,
query param, storage read, API response and WS frame goes through safeParse; (d) no request body contains
userId/ownerId/role/isTemplate and all request schemas are .strict(); (e) every user-scoped query key includes
userId; logout/401 call resetClientState; (f) 403 and 404 render the same UI; (g) links from data are https-only;
(h) safeReturnTo and ids.ts have the adversarial tests from T09/T13; (i) no source maps, no secrets, no VITE_*
secrets in dist; (j) npm audit --audit-level=high passes.
End with the Ponytail footer: what was not checked and any risk.
```

```powershell
npm run audit --workspace apps/web
```

**Done when:** every item is PASS or has a logged exception in `architecture.md` §20.2 (security rules take no exceptions).

---

### T26. Accessibility pass

**Prompt**

```text
Add Playwright + @axe-core/playwright scans for /, /overview, /scenarios/:id, /runs/:id/monitor, /supply/:runId,
/compare, /methods at 1280 px and 768 px (agent_files/rules.md §11, prd FR-UI-07/08). Fix every critical/serious
violation with the smallest change. Verify keyboard-only operation of the login form, run launcher, supply sort
headers and slider, and that every chart's data-table toggle is reachable. No new dependencies.
```

**Done when:** axe reports no critical issues and 768 px has no horizontal scroll on core screens.

---

### T27. Production build and CSP verification

**Steps**

```powershell
npm run build --workspace apps/web
Get-ChildItem apps\web\dist -Recurse -Filter *.map     # must print nothing
npm run preview --workspace apps/web                   # serves with the production CSP headers
```

1. Open `http://127.0.0.1:4173`, DevTools Console: **zero CSP violations** on every route, with a live run and with the data-table toggles.
2. In DevTools Network, confirm no request leaves the origin.
3. Check bundle size: landing and Overview first-load JS ≤ 300 KB gzipped (rules §11.3, SHOULD).
4. Test the Blob JSON download on Methods under the CSP; if blocked, switch to the API export link.

**Done when:** console is clean, no `.map` files exist, and the size report is recorded in the PR.

---

### T28. Test completion and E2E

**Prompt**

```text
Complete the minimum test set from agent_files/rules.md §12 without gold-plating: every form schema has one valid and
one invalid fixture (boundaries + strict extra field); quantile-interp; LiveClient cases; ID validators and
safeReturnTo; logout cache clearing. Add ONE Playwright E2E per agent_files/architecture.md §16.5: judge demo ->
open Overview -> start a 2,000-iteration run -> live monitor -> results -> compare with the baseline template.
It targets the preview server and the real gateway stack. Assert on visible results and the limitations banner.
No snapshot tests, no extra frameworks.
```

**Verify:** `npm run web:verify` and `npm run test:e2e --workspace apps/web`. **Done when:** both are green locally against the T06 stack.

---

### T29. CI workflow

**Prompt**

```text
Create .github/workflows/web.yml per agent_files/architecture.md §16.5. Trigger on pull_request for apps/web and
packages/contracts. Runner ubuntu-latest, Node 22.14.0, `npm ci` (never npm install), then in order:
lint, typecheck, unit tests, npm audit --audit-level=high, build, assert no *.map in dist, report bundle size.
Cache the npm cache only. Pin third-party actions to full commit SHAs. No secrets required. The E2E job belongs to
the integration pipeline (compose stack) and is not part of this file.
```

**Done when:** a test PR passes all steps.

---

### T30. Deploy the static build

Caddy serves `apps/web/dist` from `/srv/web` (single origin, `architecture.md` §16.2/§16.3), so deploying the frontend means shipping `dist`.

**Steps**

```powershell
npm ci
npm run build --workspace apps/web
Get-ChildItem apps\web\dist -Recurse -Filter *.map     # must print nothing
```

1. Copy `apps\web\dist` to the VM path mounted as `../apps/web/dist` (for example `scp -r apps\web\dist <user>@<host>:<repo>/apps/web/`).
2. On the VM: `docker compose up -d` (Caddy re-reads the static folder; no restart is needed for new files).
3. From a fresh browser and a phone hotspot: open the public URL, use the judge demo, start a 2,000-iteration run, confirm completion.
4. Confirm response headers (CSP, HSTS, nosniff) from Caddy: `curl.exe -I https://<domain>/`.

**Done when:** the public URL passes the smoke steps above.

---

### T31. Freeze and release

**Steps**

1. Nov 8, 6 pm: freeze. Only bug fixes after this, each with a one-line note in `architecture.md` §20.2.
2. Regenerate template runs **last** (backend task), then re-verify the Overview against them.
3. Run the full checklist: `rules.md` §14 (every box), `npm run web:verify`, E2E, audit, CSP console check.
4. Tag the exact commit used in the deck and video:

```powershell
git tag v1.0-submission
git push origin v1.0-submission
```

5. Submit on Devpost Nov 9; Nov 10 is buffer only.

**Done when:** the tag exists and the public URL still works from a fresh browser.

---

## Appendix A: Daily Rhythm per Task

1. Read the task and the rules it names (2 minutes).
2. Paste the prompt; let the agent work.
3. Read the diff for scope creep (anything not asked for gets deleted).
4. `npm run web:verify`; manual check from the **Verify** list.
5. Commit with the requirement ID in the subject, for example `FR-UI-09: add degraded banner`.
6. Move on. If a task slips past its target by half a day, move the next P1 item to the roadmap rather than skipping tests.

## Appendix B: Common Windows Problems

| Symptom | Fix |
|---|---|
| `npm.ps1 cannot be loaded` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Port 5173 / 4173 in use | `Get-NetTCPConnection -LocalPort 5173` then stop the process; ports are `strictPort`, so Vite will not silently switch |
| Proxy returns 502 in dev | Gateway not running or the dev override missing: re-run T06 and `curl.exe -s http://127.0.0.1:3000/health` |
| `EBADENGINE` on install | Node is not within `>=22.12 <23`; `nvm use 22.14.0` |
| A package misbehaves with `ignore-scripts=true` | Read its install script, then run it manually for that package only; note it in the PR |
| Two `zod` versions in `npm ls zod` | Align the versions in `packages/contracts` and `apps/web`, then `npm install` again |
| CRLF diffs or shell scripts failing in Docker | Confirm `.gitattributes` (`eol=lf`) and `git config core.autocrlf false`, then re-checkout |

*End of document.*
