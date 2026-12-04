# Architecture Document: Meridian ERM Suite

**Technical architecture for the Macro-Economic Enterprise Risk Platform (DATANOVA 2026 Global Data-thon)**

| Field | Value |
|---|---|
| Version | 1.0 (draft for team review) |
| Date | October 29, 2026 |
| Companion document | `prd.md` v1.0 (requirement IDs such as FR-SIM-06 refer to it) |
| Audience | The four-person build team; secondarily, competition judges reading the repo |
| Status | Design baseline. Changes after Nov 6 require a note in Section 20 (decision log) |

---

## Contents

1. Purpose, scope and refinements to the PRD
2. Architecture drivers
3. System context and container views
4. Architecture decision records
5. Frontend architecture
6. API gateway architecture
7. Compute engine architecture
8. Data architecture
9. Messaging architecture
10. Runtime views (sequences and state machine)
11. Data pipeline and calibration architecture
12. Contract and interface governance
13. Security architecture
14. Reliability and failure handling
15. Observability
16. Deployment architecture
17. Scalability and capacity
18. Repository structure and engineering conventions
19. Extensibility (how P1/P2 features slot in)
20. Decision log, tech debt and open items

---

## 1. Purpose, Scope and Refinements to the PRD

### 1.1 Purpose

This document defines **how** Meridian is built: the structure of the system, the responsibilities and boundaries of each component, the data and message flows between them, and the rules that keep the parts consistent. The PRD defines **what** and **why**.

### 1.2 Scope

Covers the web client, Node.js gateway, .NET engine, PostgreSQL, MongoDB, RabbitMQ, the reverse proxy, CI/CD and the demo environment. It doesn't cover UI visual design or the statistical derivations (see PRD Section 7).

### 1.3 Refinements to the PRD

Drafting the architecture exposed places where a small change makes the design safer or simpler. Each row below **supersedes** the PRD text it names; the PRD's requirements and acceptance criteria stay valid. The PRD was updated to v1.1 to match; see its change log (Section 19.4).

| # | PRD reference | Refinement | Why |
|---|---|---|---|
| R1 | §7.1 RNG: block-seeded generator | **Counter-based draws** keyed by `(masterSeed, iteration, streamId, drawIndex)` instead of one sequential generator per block | Keeps results identical across thread counts *and* keeps random draws aligned between runs when a mitigation changes the model. That alignment (common random numbers) is what makes the Compare view's ΔVaR meaningful. FR-SIM-06 is still satisfied. |
| R2 | §10.2 WebSocket `/ws?token=<JWT>` | Short-lived **single-use ticket** (`POST /ws-ticket`, 30 s TTL), connect with `/ws?ticket=` | Tokens in URLs leak into proxy and access logs |
| R3 | FR-AUTH-02 shared judge account | **Ephemeral per-visit demo users** cloned from a template, auto-expired after 24 h; template runs are shared read-only | A shared account lets judges overwrite each other's scenarios and see each other's runs |
| R4 | §8.4 topology | Quorum job queue with `x-delivery-limit`; separate durable queue for state events; **no cancel exchange** (cancellation uses a control document, ADR-010) | Accurate retry counting on redelivery; simpler cancellation covering queued *and* running runs |
| R5 | §9.2 / §9.3 data model | Adds `runs.heartbeat_at` (PostgreSQL) and the `snapshots`, `ingest_batches`, `run_control` collections (MongoDB) | Needed for the heartbeat reaper, immutable data snapshots, and cancellation |
| R6 | FR-DATA-05 "transformations" | Structural transforms (normalize, align, derive net load) run in Node; **statistical transforms** (log returns, volatility, correlation, PD repair, distribution fits) run in the .NET calibration job | One numerical library (MathNet) for all statistics; Node never does numerics beyond arithmetic |
| R7 | §14.2 hosting | Primary deployment is **single-origin** via a Caddy reverse proxy on one VM (static SPA + `/api` + `/ws`); split static hosting remains an option | Removes CORS and WebSocket-proxy surprises; automatic HTTPS |

---

## 2. Architecture Drivers

### 2.1 Ranked quality attributes

Ranked by their effect on the judging criteria and the 13-day schedule.

| Rank | Attribute | Why it ranks here | Concrete scenario (testable) |
|---|---|---|---|
| 1 | **Correctness and reproducibility** | A risk number that changes between identical runs destroys credibility (Data & Analytical Rigor 15%) | Same scenario version, seed, snapshot and engine version → bit-identical summary at 1, 4 and 8 threads |
| 2 | **Demo reliability** | A dead link scores zero on everything | A cold visitor reaches populated results in ≤ 2 clicks; if the engine is down, precomputed results still render with a notice |
| 3 | **Performance** | Technical Implementation is 25%; fast runs make the demo feel alive | 10,000 iterations of the P0 model finish in ≤ 3 s on 4 vCPU; click-to-first-chart ≤ 5 s |
| 4 | **Delivery speed / simplicity** | 13 days, four people | One `docker compose up` runs everything; every P1 component has a defined fallback |
| 5 | **Modifiability** | P1/P2 modules (energy, ML, forecast) must slot in without rewrites | Adding the energy module touches one new class and one registration line in the engine, plus a UI screen |
| 6 | **Security (proportionate)** | Public URL, but no sensitive data | No cross-user data leakage; no secrets in repo; rate-limited run submission |
| 7 | **Observability** | Debugging distributed failures at 2 am on Nov 8 | Any run is traceable across Node, RabbitMQ and .NET logs by `runId` |

### 2.2 Constraints

| Constraint | Source |
|---|---|
| Stack: React, Node.js, C#/.NET, PostgreSQL, MongoDB (RabbitMQ and WebSockets per the alignment notes) | Team decision, PRD §1 |
| Hard deadline Nov 10, 2026, 5:00 pm EST; internal freeze Nov 8, 6 pm | Devpost, PRD §2 |
| Deliverables: PPT, working demo link, optional video | Devpost |
| Free or low-cost hosting; always-on, WebSocket-capable | PRD §14.2 |
| Real public data only for market, shipping, weather and grid inputs | PRD §9.1 |

### 2.3 Architectural style in one paragraph

A **polyglot, queue-decoupled pipeline**: a thin synchronous HTTP edge (Node) accepts commands and serves reads; heavy numerical work happens asynchronously in a stateless .NET worker that pulls jobs from RabbitMQ; progress and results flow back through events and a document store; the browser receives live updates over WebSocket and reads immutable results over REST. Business entities live in a relational store; data-heavy, schema-flexible artifacts live in a document store. Every run is an **immutable, reproducible artifact** identified by its inputs.

---

## 3. System Context and Container Views

### 3.1 System context

```mermaid
flowchart TB
  CRO["Risk officer / analyst<br/>(browser)"]
  JUDGE["Competition judge<br/>(browser)"]
  subgraph MER["Meridian ERM Suite"]
    SYS["Web app + gateway + engine"]
  end
  FRED["Market data sources<br/>(FRED / price history)"]
  KAG["Shipping dataset<br/>(public)"]
  EIA["Grid and weather APIs<br/>(EIA, Open-Meteo)  [P1]"]

  CRO --> SYS
  JUDGE --> SYS
  SYS -- "batch ingestion (scheduled / manual)" --> FRED
  SYS -- "batch ingestion" --> KAG
  SYS -- "batch ingestion" --> EIA
```

External systems are touched **only by the ingestion pipeline**, never at request time. A run never depends on an external API being up.

### 3.2 Container view

```mermaid
flowchart LR
  subgraph Edge["Edge (single origin)"]
    CADDY["Caddy reverse proxy<br/>TLS, static SPA, /api, /ws"]
  end
  subgraph App["Application tier"]
    WEB["React SPA<br/>(static files)"]
    GW["Node.js gateway<br/>REST, WebSocket hub,<br/>ingestion CLI"]
    ENG["Engine worker (.NET)<br/>simulation + calibration consumers"]
  end
  subgraph Broker["Messaging"]
    MQ[("RabbitMQ<br/>jobs, state events,<br/>progress events, DLX")]
  end
  subgraph Data["Data tier"]
    PG[("PostgreSQL<br/>entities, scenarios,<br/>run metadata")]
    MG[("MongoDB<br/>datasets, calibration,<br/>results, control")]
  end

  CADDY --> WEB
  CADDY -- "/api" --> GW
  CADDY -- "/ws" --> GW
  GW --> PG
  GW --> MG
  GW -- "publish jobs" --> MQ
  MQ -- "consume events" --> GW
  MQ -- "jobs" --> ENG
  ENG -- "state + progress events" --> MQ
  ENG --> MG
```

### 3.3 Boundaries that must not blur

| Boundary | Rule | Enforcement |
|---|---|---|
| Engine ↔ PostgreSQL | **No connection.** The engine receives a full config snapshot in the job message | No Postgres driver in the engine's dependency list; no PG env vars in its container |
| Browser ↔ stores | Never direct; all access through the gateway | Stores bound to the internal Docker network only |
| Gateway ↔ numerics | Gateway does no statistical or Monte Carlo computation | Code review rule; no stats libraries in `gateway/package.json` |
| Frontend ↔ risk math | No risk formulas in the browser, except derived presentation values from stored quantiles (e.g., release date for a chosen confidence) | Review rule |
| Run results | Immutable after completion; edits create new runs | No update endpoints for results; `simulation_runs` writes are insert-or-replace by `runId` only before completion |

---

## 4. Architecture Decision Records

Format: decision, rationale, trade-off and the signal that would make us revisit it.

| ID | Decision | Rationale | Trade-off / revisit trigger |
|---|---|---|---|
| ADR-001 | **Polyglot split: .NET for compute, Node for I/O and orchestration** | C# gives true multi-core parallelism (`Parallel.For`), value types and low-allocation loops; Node excels at WebSockets and async I/O. Matches the team's stack and the Technical Implementation criterion | Two toolchains to build and test. Revisit only if the team can't staff both |
| ADR-002 | **Asynchronous jobs through RabbitMQ** | Decouples request latency from compute time; gives retries, dead-lettering, back-pressure and horizontal scaling with no custom code | One more service to run. **Fallback (decided Nov 4):** HTTP job POST + Server-Sent Events behind the same `IJobPublisher` / `IEventSource` interfaces |
| ADR-003 | **Two stores with strict ownership:** PostgreSQL for relational business data, MongoDB for datasets, time series and results | Entities need constraints and joins (BOM graph, orders). Results and time series are write-heavy, schema-flexible and chunkable | Two backup stories and two query languages. Acceptable at this scale; document ownership in Section 8.2 |
| ADR-004 | **Full config snapshot inside the job message** | Run is reproducible even after entities change; engine needs no relational access; messages stay small (< 64 KB) | Large scenarios could exceed comfortable message size; if so, store the snapshot in MongoDB and pass its ID |
| ADR-005 | **Counter-based random draws** (see R1) | Determinism independent of partitioning; stable draws across config changes enable common random numbers; trivially parallel | Slightly more arithmetic per draw than a sequential generator; negligible at ~250 draws/iteration. Must pass the uniformity/independence tests in Section 7.7 |
| ADR-006 | **Worker writes results directly to MongoDB** | Avoids shipping megabytes through the broker and the gateway | Engine holds Mongo credentials (scoped role, Section 13.3) |
| ADR-007 | **Gateway is the only writer to PostgreSQL;** run status changes are driven by events from the worker | Single owner of relational state, simple consistency model | Status can lag the worker by milliseconds; the UI treats events as truth for live display and PostgreSQL as truth for history |
| ADR-008 | **WebSocket for progress, REST for everything else** | Progress is high-frequency and one-directional; results are cacheable immutable documents | Two channels. Client resynchronizes via `GET /runs/:id` after any reconnect |
| ADR-009 | **Modular monolith inside each service** (no microservice sprawl) | The "microservices" are the three deployables plus stores; further splitting costs more than it earns in 13 days | Revisit if modules need independent scaling (not expected) |
| ADR-010 | **Cancellation via a `run_control` document polled by the worker** every 500 ms | One mechanism covers cancel-before-start and cancel-while-running; no extra exchange; survives worker restarts | ≤ 500 ms latency, one tiny indexed read per poll. Well inside the 2 s requirement (FR-SIM-05) |
| ADR-011 | **Judge-demo fallback with precomputed template runs** | Demo must survive engine outage, cold hosts and conference-wifi-grade conditions (NFR-REL-02) | Template results become stale if the model changes; regenerate as the last step before the Nov 8 freeze |
| ADR-012 | **Single-origin deployment behind Caddy** (R7) | Same-origin means no CORS, simple WebSocket upgrade, automatic TLS | Static SPA served from the VM, not a CDN. Fine for judge traffic |
| ADR-013 | **JWT bearer tokens held in memory** (+ `sessionStorage` to survive refresh); 1 h expiry | Matches PRD API contract; avoids cookie/CSRF handling | XSS would expose the token; mitigated by strict CSP and no third-party scripts |
| ADR-014 | **One heavy compute job at a time per worker process** (`ComputeGate` semaphore) | Prevents calibration and simulation fighting over cores and distorting benchmarks | Throughput scales by adding worker containers, not threads |
| ADR-015 | **Idempotent, forward-only state transitions** | Redelivered or duplicated events can't corrupt run state | Requires conditional `UPDATE ... WHERE status IN (...)` everywhere; centralized in one repository method |

---

## 5. Frontend Architecture

### 5.1 Stack and responsibilities

React 18 + TypeScript + Vite; TanStack Query for server state; Zustand for ephemeral live-run state; React Hook Form + Zod for the Scenario Builder; Chart.js (canvas) for distributions; D3 for the supply network graph (P1); Tailwind for styling; React Router for navigation.

The SPA renders and edits. It performs no risk math. The single exception is **presentation derivations from stored quantiles**, such as the recommended release date for a user-chosen confidence level (FR-SC-05), which interpolates between quantiles the engine already persisted.

### 5.2 State model

| Kind of state | Where it lives | Notes |
|---|---|---|
| Server state (entities, scenarios, run metadata, results) | TanStack Query cache | Results are **immutable**: `staleTime: Infinity`. Entities use short stale times and invalidate on mutation |
| Live run progress | Zustand store keyed by `runId`, fed by the WebSocket client | Holds the latest progress snapshot and a downsampled convergence trace; progress is cleared at completion, while a failed run's closed-set error code remains available to its monitor |
| Form state | React Hook Form, validated by shared Zod schemas | Same schemas the gateway uses (Section 12) |
| Auth | In-memory token + `sessionStorage` mirror | Cleared on logout and on 401 |
| UI preferences (selected runs for Compare, chart toggles) | URL query string where sharable, component state otherwise | Compare selections are deep-linkable |

### 5.3 Live connection handling

1. After login, the client requests a ticket (`POST /ws-ticket`) and opens `/ws?ticket=...`.
2. A single `LiveClient` module owns the socket: heartbeat (ping/pong), exponential backoff reconnect (0.5 s → 8 s, jittered), and a typed event bus.
3. **On every (re)connect**, the client refetches `GET /runs/:id` for any run it believes is active, so missed events never leave stale UI. Events carry a monotonic `seq` per run; out-of-order or duplicate events are ignored.
4. Progress events update the store only; React components subscribe with selectors so a 4 Hz stream re-renders just the progress widgets.

### 5.4 Charting rules

- Charts consume **binned data** (histogram bins, fan-chart percentiles) delivered by the results endpoint, never 10,000-point raw arrays, except on explicit "view samples" actions (P1).
- Each chart type is one reusable component: `HistogramChart`, `FanChart`, `ContributionBar`, `ConvergenceLine`, `HeatmapMatrix`, `NetworkGraph`.
- Every chart has: axis titles with units, an accessible data-table toggle (NFR-A11Y-01), a colorblind-safe palette from one theme file, and an assumption/data badge where relevant.
- Sign convention is stated on every risk chart (loss positive, earnings impact negative).

The optional `GET /runs/:id/results` slices are `energy` (`quarterlyCostMultiplier` bin edges/counts and
`netLoadPercentiles` by balancing authority) and `market` (`factorFans` with precomputed percentile paths and
`correlation` factor labels/matrix). They contain aggregate bins and percentiles only; the Energy and Market
screens do not request raw samples. The 72-hour energy forecast remains P2.

### 5.5 Route map

| Route | Screen | Primary queries |
|---|---|---|
| `/` | Landing + judge demo entry | none |
| `/overview/:runId?` | Executive Overview | `run`, `results` |
| `/scenarios`, `/scenarios/:id` | Scenario list / Builder | `scenarios`, `entities`, `assumptions` |
| `/runs/:id/monitor` | Run Monitor | live store, `run` |
| `/supply/:runId` | Supply Chain | `results.perOrder`, `calibration` |
| `/compare?ids=` | Compare | `compare` |
| `/methods` | Data & Methods | `data/sources`, `data/quality`, `data/calibration`, `assumptions` |
| `/energy/:runId` (P1) | Energy | `results.energy` |
| `/market/:runId` (P1) | Market | `results.market` |

### 5.6 Error and degraded-mode behavior

| Condition | Behavior |
|---|---|
| `/ready` reports `engineOnline: false` | Persistent banner: "Live simulation is unavailable; showing precomputed results." Run button disabled; template runs still viewable |
| WebSocket down | Banner + automatic polling of `GET /runs/:id` every 2 s for active runs |
| 401 | Clear token, route to landing, offer judge demo again |
| 429 | Show rate-limit message with retry-after |
| Run failed | Show error code and a plain-language explanation; keep the scenario editable |

### 5.7 Folder structure

```
apps/web/src/
  app/            router, providers, layout
  features/
    overview/  scenario-builder/  runs/  supply/  compare/  methods/  energy/  market/
  components/     charts/, kpi/, badges/, tables/
  lib/            api-client.ts, live-client.ts, auth.ts, format.ts, quantile-interp.ts
  stores/         live-runs.ts, auth.ts
  theme/          palette.ts, tokens.css
  types/          (re-exported from packages/contracts)
```

---

## 6. API Gateway Architecture

### 6.1 Layering

```
HTTP route → controller (parse/validate, map errors)
           → service (business rules, orchestration, transactions)
           → repository (SQL or Mongo queries only)
           → infra client (pg pool, Mongo client, AMQP channel)
```

Rules: controllers never touch repositories; services never import Express/Fastify types; repositories contain no business rules. Dependencies are constructor-injected from one composition root (`main.ts`), which makes the SSE fallback (ADR-002) a swap of two implementations.

### 6.2 Modules

| Module | Responsibility | Key interfaces |
|---|---|---|
| `auth` | Registration, login, Argon2id hashing, JWT issue/verify, demo-user provisioning, ticket issue | `AuthService`, `TicketStore` (in-memory Map with TTL, single use) |
| `entities` | CRUD for suppliers, parts, BOM, routes, facilities, orders, exposures; BOM acyclicity check | `EntityService`, `BomValidator` |
| `scenarios` | Versioned scenario configs; clone; preset loading | `ScenarioService` |
| `runs` | Validate, snapshot, persist `queued`, publish job; cancel; status queries; heartbeat reaper | `RunService`, `JobPublisher`, `RunStateRepository` |
| `events` | Consume state and progress events, apply transitions, forward to WebSocket hub | `StateEventConsumer`, `ProgressEventConsumer`, `EventSource` |
| `ws` | Connection registry, ticket auth, fan-out, backpressure | `WsHub` |
| `data` | Methods-screen reads (sources, quality, calibration), ingestion trigger | `DataCatalogService`, `IngestionLauncher` |
| `assumptions` | Registry reads/exports | `AssumptionService` |
| `health` | `/health`, `/ready` with dependency probes | `ReadinessProbe` |
| `ingestion/` (separate entrypoint) | Extract → validate → clean → structural transform → load | Section 11 |

### 6.3 Request pipeline (middleware order)

1. Request ID + structured logging context
2. Security headers, body size limit (256 KB)
3. Rate limiter (per-IP before auth, per-user after)
4. JWT verification (except public routes)
5. Role check (route metadata)
6. Zod validation of params, query, body
7. Controller → service
8. Central error handler mapping domain errors to `{ error: { code, message, details? } }`

### 6.4 Run submission (`POST /runs`) in detail

1. Authorize: user owns the scenario version or it is a template.
2. Enforce limits: iterations ≤ 100,000 (≤ 20,000 for demo users), ≤ 3 active runs per user, queue depth under a global cap (e.g., 20).
3. **Build the config snapshot**: resolve scenario version config + referenced entities + active assumptions + mitigation list into one self-contained JSON object. Validate it against the engine contract JSON Schema.
4. Resolve `snapshotId` (latest completed data snapshot unless pinned) and `seed` (generate if absent; always stored).
5. In one PostgreSQL transaction, insert `runs(status='queued')`.
6. Publish to `erm.jobs` with publisher confirms. If the publish fails, mark the run `failed` (`PUBLISH_FAILED`) and return 503. **Never leave a `queued` row without a message.**
7. Return `202 { runId }`.

### 6.5 Run state machine ownership

PostgreSQL is updated **only** by `StateEventConsumer`, using forward-only conditional updates (ADR-015):

```sql
UPDATE runs SET status = $new, finished_at = $ts, mongo_run_id = $mid
WHERE id = $id AND status = ANY($allowed_previous);   -- 0 rows updated = duplicate/late event, ack and ignore
```

Transition table and the reaper are in Section 10.3.

### 6.6 WebSocket hub

| Aspect | Design |
|---|---|
| Registry | `Map<userId, Set<WebSocket>>`; a socket belongs to exactly one user (from the ticket) |
| Authorization | Event for run R is delivered only to sockets whose user owns R (ownership cached from the `runs` row; template runs: no live events) |
| Heartbeat | Server ping every 25 s; terminate if no pong in 10 s |
| Backpressure | Per-socket `bufferedAmount` threshold (e.g., 256 KB). Above it, **drop progress events** (lossy by design) and always deliver terminal events |
| Coalescing | At most one progress message per run per 250 ms per socket (latest wins) |
| Envelope | `{ type, runId, seq, ts, ...payload }` |
| Shutdown | Close with code 1001 on SIGTERM; clients reconnect |

### 6.7 Heartbeat reaper

A timer (every 15 s) marks runs as failed when `status = 'running'` and `heartbeat_at` is older than 60 s (`HEARTBEAT_TIMEOUT`), and runs stuck in `queued` for more than 10 minutes (`QUEUE_TIMEOUT`). `heartbeat_at` is refreshed from progress events, written at most every 5 s per run to avoid database chatter. A late `completed` event still wins if its transition is allowed (see state table), so a slow-but-alive run isn't lost.

### 6.8 Folder structure

```
apps/gateway/src/
  main.ts                 composition root
  config/                 env parsing (zod), constants
  infra/                  pg.ts, mongo.ts, amqp.ts, logger.ts, metrics.ts
  modules/
    auth/ entities/ scenarios/ runs/ events/ ws/ data/ assumptions/ health/
  ingestion/
    cli.ts  pipeline.ts
    sources/   (one adapter per dataset)
    stages/    validate.ts  clean.ts  transform.ts  load.ts
  http/                   server.ts, middleware/, error-handler.ts
packages/contracts/       zod schemas, JSON Schemas, fixtures (shared with web and engine tests)
```

---

## 7. Compute Engine Architecture

### 7.1 Solution layout (.NET)

```
engine/
  Meridian.sln
  src/
    Meridian.Engine.Core/          pure math + model code; NO I/O, NO framework dependencies
    Meridian.Engine.Calibration/   statistical fitting (uses MathNet.Numerics)
    Meridian.Engine.Contracts/     job/event/result DTOs + JSON schema validation
    Meridian.Engine.Persistence/   MongoDB repositories
    Meridian.Engine.Messaging/     RabbitMQ consumers, publishers
    Meridian.Engine.Worker/        Generic Host: wiring, health, graceful shutdown
  tests/
    Meridian.Engine.Core.Tests/    math, determinism, statistical tests (xUnit)
    Meridian.Engine.Integration.Tests/
  bench/
    Meridian.Engine.Bench/         BenchmarkDotNet
```

Dependency direction: `Worker → Messaging, Persistence, Calibration → Core`. `Core` references nothing else (NFR-MAINT-02). This keeps the numerical code testable without Docker and benchmarkable in isolation.

### 7.2 Core abstractions

```csharp
public interface IRiskModule
{
    string Id { get; }
    int StreamId { get; }                                  // fixed per module, used in counter-based draws
    void Prepare(SimulationConfig cfg, CalibrationSet cal); // compile config into struct-of-arrays
    void Simulate(in IterationContext ctx, ref IterationOutput output);
}

public readonly struct IterationContext
{
    public int Iteration { get; }
    public double SystemicStress { get; }   // M, set by MarketModule before others run
    public Draws Draws { get; }             // stateless: Draws.Normal(streamId, index), Draws.Uniform(...)
}
```

Execution order per iteration is fixed: `MarketModule` (computes M) → `SupplyChainModule` → `EnergyModule` (P1) → `EarningsAggregator`. Adding a module means implementing `IRiskModule` and adding one registration line (Section 19).

### 7.3 Counter-based draws (R1, ADR-005)

A draw is a pure function of its address, never of mutable generator state:

```
u = Uniform( Mix64( seed ⊕ Mix64( iteration ⊕ Mix64( streamId ⊕ Mix64( drawIndex ) ) ) ) )   // 53-bit mantissa, open interval (0,1)
z = Φ⁻¹(u)                                                                                     // Wichura AS241 inverse normal CDF
```

`Mix64` is the SplitMix64 finalizer. Consequences:

- **Thread-count independence:** iteration `i` yields the same numbers wherever it runs.
- **Common random numbers across scenarios:** the draw for "leg 3 of part P-17, iteration 4,812" is the same in the baseline and the mitigated run, even if the mitigation adds or removes other legs. Draw indices are assigned from **stable entity IDs**, not loop counters.
- **Fixed draw budget per entity:** each leg and event consumes its draws whether or not they affect the outcome, so toggling a feature doesn't shift unrelated draws.

### 7.4 Compiled model (struct-of-arrays)

`Prepare` converts the object-shaped config into flat arrays so the hot loop touches contiguous memory and allocates nothing:

| Array group | Contents |
|---|---|
| Supply graph | `int[] topoOrder`, `int[] partLegStart`, `int[] legCount`, `double[] legMu`, `double[] legSigma`, `int[] legEntityId` |
| Events | `double[] eventZThreshold` (= Φ⁻¹(1 − p)), `double[] triMin/triMode/triMax`, `int[] eventEntityId` |
| Orders | `int[] orderProductPart`, `double[] revenue`, `double[] deadlineDays`, `double[] penaltyRate`, `double[] lostSalesFrac` |
| Market | `double[] mu`, `double[] sigma`, `double[,] L` (Cholesky factor), exposure vectors |
| Energy (P1) | Sorted array of historical quarterly multipliers (empirical quantile function) |

### 7.5 Parallel execution

```
SimulationRunner.Run(job, ct):
    allocate result arrays (length N) per metric       // shared, preallocated; each iteration writes only its own index
    blocks = ceil(N / blockSize)                       // blockSize default 1,000; a unit of scheduling, not of randomness
    Parallel.For(0, blocks, options{ MaxDegreeOfParallelism = P, CancellationToken = ct }, b =>
        for i in blockRange(b):
            ctx = IterationContext(i, ...)
            foreach module in modules: module.Simulate(ctx, ref out)
            write out into result arrays at index i
        Volatile.Write(blockDone[b], true)             // publishes completion for progress sampling
        Interlocked.Add(ref iterationsDone, blockLength)
    )
    reduce (single-threaded, index order): sort copies for quantiles, CVaR, histograms, contributions, batch means
```

Why this is deterministic: results for index `i` don't depend on scheduling (counter-based draws, no shared mutable state in the loop), and the reductions run after the parallel phase in fixed order.

**Progress sampling:** a timer thread (not a worker thread) fires every 250 ms, reads `iterationsDone`, and computes partial statistics **only from blocks whose `blockDone` flag is set**, then publishes `run.progress`. Partial statistics may differ between runs (they depend on which blocks finished); final results never do.

**Memory:** at N = 100,000 with ~10 metrics, result arrays total ~8 MB; per-order lead-time arrays for 25 orders add ~20 MB. Well inside a 2 GB container.

### 7.6 Calibration service

Same process, separate consumer and queue (`erm.calib.jobs`), sharing the `ComputeGate` (ADR-014).

| Step | Detail |
|---|---|
| Input | `snapshotId` referencing clean data in MongoDB |
| Lead times | Group by (mode, region); pool sparse groups; fit lognormal (MLE), Weibull, gamma; compute AIC and KS; chronological 80/20 split coverage check |
| Market | Daily log returns → annualized volatility → correlation matrix → positive-definiteness check → nearest-PD repair (logged) → Cholesky factor |
| Energy (P1) | Quarterly cost multipliers from net-load percentiles and the tier table; empirical CDF; lognormal fallback if < 20 quarters |
| Output | `calibration_params`, `market_stats`; marks the snapshot `calibrated` and emits `calibration.completed` |
| Failure | Any group failing minimum-sample rules falls back to the parent group and records the fallback; hard failures emit `calibration.failed` with the group and reason |

### 7.7 Engine verification hooks

| Check | Where |
|---|---|
| Uniformity (KS), lag-1 serial correlation, correlation across `streamId`s and across adjacent `drawIndex`es for the counter-based generator | `Core.Tests` (P0, must pass before any model test is trusted) |
| `Φ⁻¹` accuracy vs MathNet across the unit interval including tails | `Core.Tests` |
| Same inputs at `MaxDegreeOfParallelism` 1 and 8 produce identical summary | `Core.Tests` |
| Baseline vs mitigated run with the same seed: unaffected orders show **exactly** equal samples | `Core.Tests` (proves CRN works) |
| Benchmarks: 10k and 100k iterations, P0 model | `Bench`, results copied to deck slide 8 |

Expected compute cost: roughly 250 draws per iteration in the P0 model (about 2.5 million draws at 10k iterations). The compute phase should be a small fraction of the 3 s budget; persistence and serialization will likely dominate. **Measure before optimizing.**

### 7.8 Engine host behavior

- .NET Generic Host with two `BackgroundService` consumers (simulate, calibrate) using the async RabbitMQ client; prefetch = 1 each; `ComputeGate` ensures one heavy job at a time.
- **Job handling:** validate message against contract → reject unknown `engineContract` major versions (no requeue, emit `run.failed: CONTRACT_MISMATCH`) → check `run_control` (cancelled before start → emit `run.cancelled`, ack) → run → persist → emit completion → ack.
- **Error classification:** *permanent* errors (invalid config, contract mismatch, numeric failure) → `nack(requeue:false)` to the DLX, emit `run.failed`; *transient* errors (Mongo/RabbitMQ unavailable) → `nack(requeue:true)`, bounded by the queue's delivery limit.
- **Wall-clock guard:** a per-run timeout (default 120 s) cancels the run and emits `run.failed: RUN_TIMEOUT`.
- **Graceful shutdown (SIGTERM):** stop consuming; give the active run up to 30 s; if unfinished, `nack(requeue:true)` so another worker picks it up (deterministic, so it reproduces the same result).
- **Health:** HTTP `/health` (process up) and `/ready` (Mongo reachable, RabbitMQ connected) on an internal port.

---

## 8. Data Architecture

Entity and collection catalogues live in PRD §9.2 and §9.3. This section adds ownership, DDL, document shapes, consistency rules and retention.

### 8.1 Ownership matrix

W = writes, R = reads, `–` = no access. **Each datum has one writer.**

| Store / object | Gateway | Engine | Notes |
|---|---|---|---|
| PG: `users`, `companies`, `facilities`, `suppliers`, `parts`, `bom_items`, `supplier_parts`, `routes`, `orders`, `market_exposures`, `assumptions` | W/R | – | Engine sees these only through the job's config snapshot |
| PG: `scenarios`, `scenario_versions` | W/R | – | |
| PG: `runs` | W/R | – | Updated only by the event consumer (ADR-007) |
| PG: `audit_log` | W | – | |
| Mongo: `raw_ingest`, `shipments_clean`, `market_prices`, `weather_hourly`, `grid_hourly` | W/R | R | Written by ingestion; read by calibration |
| Mongo: `ingest_batches`, `dq_reports` | W/R | – | |
| Mongo: `snapshots` | W/R | R | Created by gateway after ingestion; `calibrated` flag set by engine (single field, see 8.7) |
| Mongo: `calibration_params`, `market_stats` | R | W/R | Written by calibration job |
| Mongo: `simulation_runs`, `simulation_samples` | R | W | Insert-or-replace by `runId` until completion, then immutable |
| Mongo: `run_control` | W | R | Gateway writes cancel requests; worker polls |
| Mongo: `run_progress` (debug, TTL) | – | W | Optional |

### 8.2 Relational model (core relationships)

```mermaid
erDiagram
  users ||--o{ scenarios : owns
  scenarios ||--o{ scenario_versions : has
  scenario_versions ||--o{ runs : "executed as"
  companies ||--o{ facilities : operates
  companies ||--o{ market_exposures : holds
  suppliers ||--o{ supplier_parts : supplies
  parts ||--o{ supplier_parts : "sourced via"
  parts ||--o{ bom_items : "parent of"
  parts ||--o{ orders : "ordered as product"
  suppliers ||--o{ routes : ships
  facilities ||--o{ routes : receives
```

### 8.3 DDL excerpts (authoritative for the tricky tables)

```sql
CREATE TABLE scenario_versions (
  id           BIGSERIAL PRIMARY KEY,
  scenario_id  BIGINT NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
  version      INT    NOT NULL,
  config_json  JSONB  NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scenario_id, version)
);

CREATE TABLE bom_items (
  parent_part_id BIGINT NOT NULL REFERENCES parts(id) ON DELETE RESTRICT,
  child_part_id  BIGINT NOT NULL REFERENCES parts(id) ON DELETE RESTRICT,
  quantity       NUMERIC(12,4) NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (parent_part_id, child_part_id),
  CHECK (parent_part_id <> child_part_id)
);

CREATE TABLE runs (
  id                  TEXT PRIMARY KEY,                       -- 'r_' + ULID (sortable, URL-safe)
  scenario_version_id BIGINT NOT NULL REFERENCES scenario_versions(id) ON DELETE RESTRICT,
  owner_id            BIGINT REFERENCES users(id) ON DELETE SET NULL,
  is_template         BOOLEAN NOT NULL DEFAULT FALSE,         -- shared read-only demo runs
  status              TEXT NOT NULL CHECK (status IN
                        ('queued','running','cancelling','completed','failed','cancelled')),
  seed                BIGINT NOT NULL,                        -- 64-bit seed stored as signed; engine reinterprets bits
  iterations          INT NOT NULL CHECK (iterations BETWEEN 1000 AND 100000),
  snapshot_id         TEXT NOT NULL,
  engine_contract     TEXT NOT NULL,
  engine_version      TEXT,
  mongo_run_id        TEXT,
  error_code          TEXT,
  error_detail        TEXT,
  queued_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at          TIMESTAMPTZ,
  finished_at         TIMESTAMPTZ,
  heartbeat_at        TIMESTAMPTZ
);
CREATE INDEX runs_owner_idx   ON runs (owner_id, queued_at DESC);
CREATE INDEX runs_active_idx  ON runs (status) WHERE status IN ('queued','running','cancelling');
```

BOM cycle check at write time (gateway, inside the same transaction as the insert; reject if it returns a row):

```sql
WITH RECURSIVE descendants(part_id) AS (
  SELECT $child::bigint
  UNION
  SELECT b.child_part_id FROM bom_items b JOIN descendants d ON b.parent_part_id = d.part_id
)
SELECT 1 FROM descendants WHERE part_id = $parent LIMIT 1;
```

### 8.4 Document shapes (MongoDB)

**`snapshots`** (immutable pointer to a coherent data state):

```json
{
  "_id": "snap_2026_11_02_a",
  "createdAt": "2026-11-02T09:41:00Z",
  "ingestBatchIds": ["ib_shipments_01", "ib_market_03"],
  "checksums": { "shipments_clean": "sha256:…", "market_prices": "sha256:…" },
  "calibrated": true,
  "calibrationVersion": "1.0",
  "licenses": [ { "source": "DataCo", "license": "<verified text>", "retrieved": "2026-11-01" } ]
}
```

**`calibration_params`:**

```json
{
  "snapshotId": "snap_2026_11_02_a",
  "group": { "mode": "Standard Class", "region": "Western Europe" },
  "n": 4120,
  "best": { "dist": "lognormal", "mu": 1.42, "sigma": 0.31, "aic": 18234.1, "ks": 0.018 },
  "comparators": [ { "dist": "weibull", "aic": 18301.7 }, { "dist": "gamma", "aic": 18260.2 } ],
  "holdout": { "p90Coverage": 0.91, "n": 824 },
  "fallbackFrom": null
}
```

(Numbers are format illustrations, not results.)

**`simulation_runs`** (summary; everything the UI needs for Overview, Supply and Compare without touching raw samples):

```json
{
  "_id": "r_01J…",
  "status": "completed",
  "seed": "20261029", "iterations": 10000,
  "snapshotId": "snap_2026_11_02_a", "engineVersion": "1.0.3", "engineContract": "1.0",
  "kpis": { "meanLoss": 0, "var95": 0, "var99": 0, "cvar95": 0, "cvar99": 0, "pMiss": 0,
            "ci95": { "var99": [0, 0] } },
  "contributions": { "supply": { "cvar99": 0 }, "energy": { "cvar99": 0 }, "market": { "cvar99": 0 } },
  "histogram": { "metric": "loss", "edges": [], "counts": [] },
  "perOrder": [ { "orderId": "o_1", "pOnTime": 0, "expectedDelayDays": 0,
                  "q": { "50": 0, "90": 0, "95": 0, "99": 0 } } ],
  "leadTimeHistogram": { "edges": [0, 5, 10], "counts": [2, 8] },
  "convergence": { "batches": 20, "var99BatchMean": 0, "var99StdErr": 0, "trace": [] },
  "timings": { "computeMs": 0, "persistMs": 0 },
  "createdAt": "…"
}
```

`expectedDelayDays` and `leadTimeHistogram` are additive result fields. Older
results may omit either; the Supply Chain view labels missing expected delay
and histogram data rather than deriving or substituting values. The view
matches per-order deadlines from the scenario version and uses `1 - pOnTime`
for the probability of missing that deadline.

**`run_control`:** `{ "_id": "r_01J…", "cancelRequested": true, "requestedAt": "…" }` with a TTL index (24 h).

**`dq_reports`:** per `ingest_batch_id`: `{ stages: [ { name, rowsIn, rowsOut, rejected: { reason: count } } ], before: { field: { mean, std, p99 } }, after: { field: { mean, std, p99 } } }`.

The Methods API (`GET /data/sources`, `/data/quality`, `/data/calibration`, and
`/assumptions`) projects these records for the browser. The following additions
are optional so existing responses remain valid:

- Sources may include `url` and `license: { text, url, retrieved }`.
- Quality reports may include per-field `before` and `after` mean, standard
  deviation and P99 statistics.
- Calibration may include `fitGroups`, each with the `(mode, region)`, sample
  count, best distribution/AIC/KS, density histogram bins, fitted PDF density
  values aligned to those bins, QQ theoretical/empirical quantiles and holdout
  P90 coverage. It may also include coverage, backtest, convergence and
  reproducibility validation summaries.
- Assumption responses may include the parameter rationale. The JSON export
  endpoint is `GET /assumptions/export` and returns the assumptions response
  shape.

The UI labels omitted optional data as not reported; it does not estimate or
fill in missing values.

### 8.5 Indexes and retention

| Object | Index / policy |
|---|---|
| `simulation_runs` | `_id` (runId); `owner/createdAt` is queried from PostgreSQL, so none needed here |
| `simulation_samples` | compound `(runId, metric, chunkIndex)`; TTL on `createdAt` = 14 days (FR-SIM-08) |
| `shipments_clean` | `(mode, region, order_date)` |
| `market_prices` / `grid_hourly` / `weather_hourly` | Time series collections (granularity: days or hours) with `metaField` per symbol/authority/location |
| `run_control`, `run_progress` | TTL 24 h |
| PG `runs` | Per DDL above; keep last 50 runs per user via a nightly delete job (summaries stay in Mongo until the user deletes) |

### 8.6 Consistency model (no distributed transactions)

The system is **eventually consistent by design**, with explicit write ordering so partial failures are recoverable:

1. Gateway inserts `runs(queued)` in PostgreSQL, **then** publishes the job. Publish failure → compensating update to `failed`.
2. Engine writes **all result documents to MongoDB first**, then publishes `run.completed`. A crash between the two leaves complete results and no event; on redelivery the worker finds an existing completed `simulation_runs` document for the `runId`, skips recomputation, republishes `run.completed`, and acks (idempotency, Section 9.5).
3. Gateway applies `run.completed` to PostgreSQL via the conditional update. A run is **visible as completed only after its Mongo results exist**.
4. Snapshot `calibrated` is the one field the engine writes into a gateway-created document; it uses a field-level `$set` and nothing else touches that field, so single-writer-per-field still holds.

### 8.7 Migrations and seeding

- PostgreSQL: versioned SQL migrations (`node-pg-migrate`), run by the gateway container on start with an advisory lock.
- MongoDB: idempotent `ensureIndexes()` at startup in both gateway and engine for the collections each owns.
- Seeds: `seed:entities` (Halcyon company, suppliers, parts, BOM, orders; `is_synthetic = true`), `seed:assumptions`, `seed:templates` (template scenarios + precomputed template runs, regenerated before the freeze).

### 8.8 Lineage

Every result is traceable: `run → scenario_version (config) + snapshot (data) + engine_version + seed`. The Methods screen renders this chain for any run, which doubles as evidence of reproducibility for judges.

---

## 9. Messaging Architecture

### 9.1 Topology (final, incorporating R4)

| Object | Type | Properties | Purpose |
|---|---|---|---|
| `erm.jobs` | direct exchange, durable | routing keys `simulate`, `calibrate` | Job submission |
| `erm.sim.jobs` | **quorum** queue | `x-delivery-limit=3`, `x-dead-letter-exchange=erm.dlx`, `x-dead-letter-routing-key=dead` | Simulation jobs; consumer prefetch 1 |
| `erm.calib.jobs` | quorum queue | same policy | Calibration jobs |
| `erm.dlx` | direct exchange | | Dead letters |
| `erm.dead` | durable queue | consumed by the gateway | Marks stranded runs `failed` |
| `erm.events` | topic exchange, durable | keys below | All worker-originated events |
| `erm.events.state` | durable queue | bound to `run.*.started`, `run.*.completed`, `run.*.failed`, `run.*.cancelled`, `calibration.*.*` | **Competing consumers** apply state transitions exactly-once-effectively |
| `erm.events.progress.<instanceId>` | exclusive, auto-delete | `x-max-length=1000`, `x-overflow=drop-head`; bound to `run.*.progress` | Per-gateway-instance live feed; lossy by design |

Topology is declared in `infra/rabbitmq/definitions.json` (loaded at broker start) **and** asserted idempotently by each service on connect. Quorum queues are valid on a single node and give accurate delivery counting.

### 9.2 Message conventions

| Item | Rule |
|---|---|
| Format | JSON, UTF-8; schema-validated on both sides (Section 12) |
| Persistence | Jobs and state events persistent; progress events transient |
| Headers | `message-id` (= `runId` for jobs), `x-trace-id`, `x-engine-contract`, `type`, `timestamp` |
| Size | Jobs < 64 KB (ADR-004); events < 4 KB |
| Publisher | Confirms enabled; publish awaits confirm; failure surfaces to the caller |
| Consumer | Manual ack, prefetch 1 (workers) / 20 (gateway event consumers) |

### 9.3 Event catalogue

| Event (routing key) | Payload (besides envelope `runId`, `seq`, `ts`) | Producer → Consumer |
|---|---|---|
| `run.started` | `engineVersion`, `iterations`, `threads` | Worker → state queue |
| `run.progress` | `pct`, `iterationsDone`, `itersPerSec`, `partial { meanLoss, var95 }` | Worker → progress queues |
| `run.completed` | `mongoRunId`, `timings { computeMs, persistMs }` | Worker → state queue |
| `run.failed` | `errorCode`, `errorDetail` | Worker → state queue |
| `run.cancelled` | `iterationsDone` | Worker → state queue |
| `calibration.<snapshotId>.completed` / `.failed` | `groups`, `fallbacks` / `errorCode`, `group` | Worker → state queue |

Error codes (closed set, documented in `contracts`): `INVALID_CONFIG`, `CONTRACT_MISMATCH`, `NUMERIC_FAILURE`, `RUN_TIMEOUT`, `PERSIST_FAILED`, `DELIVERY_LIMIT_EXCEEDED`, `HEARTBEAT_TIMEOUT`, `QUEUE_TIMEOUT`, `PUBLISH_FAILED`, `INTERNAL`.

### 9.4 Delivery semantics

| Concern | Guarantee / design |
|---|---|
| Job delivery | At-least-once; consumer acks after results persisted and completion event published |
| Duplicate jobs | Possible after redelivery; made harmless by idempotent processing (9.5) |
| Event delivery to state consumer | At-least-once; transitions are conditional and forward-only (ADR-015) |
| Ordering | **Not guaranteed across queues.** A late `progress` can arrive after `completed`. Clients and the hub ignore progress for runs already terminal and use `seq` to drop stale events |
| Retries | Transient errors: requeue up to the delivery limit (3 total attempts). Permanent errors: dead-letter immediately |
| Poison messages | Land in `erm.dead`; the gateway marks the run `failed` (`DELIVERY_LIMIT_EXCEEDED` or the worker's own code) |

### 9.5 Idempotency rules (worker)

1. On receipt, look up `simulation_runs/<runId>`. If `status = completed`: republish `run.completed`, ack, stop.
2. If a partial document exists (crashed mid-persist): delete this run's sample chunks and recompute. Determinism makes the replacement identical.
3. Persist samples with unordered bulk inserts; write the summary document **last** with `status: completed`. The summary's presence is the commit marker.

### 9.6 Fallback abstraction (ADR-002)

The gateway depends on two interfaces only; RabbitMQ and the SSE fallback are interchangeable implementations.

```ts
interface JobPublisher {
  publish(job: SimulateJob): Promise<void>;                 // rejects on failure
}
interface EventSource {
  onState(handler: (e: StateEvent) => Promise<void>): void;
  onProgress(handler: (e: ProgressEvent) => void): void;
}
// Fallback: HttpJobPublisher POSTs to the engine's /jobs endpoint;
// EngineSseEventSource subscribes to the engine's /events stream.
```

The engine mirrors this with `IJobSource` (RabbitMQ consumer vs. HTTP endpoint) and `IEventSink`. Core code sees neither.

---

## 10. Runtime Views

### 10.1 Happy path: start a run and watch it finish

```mermaid
sequenceDiagram
  autonumber
  participant UI as React SPA
  participant GW as Gateway
  participant PG as PostgreSQL
  participant MQ as RabbitMQ
  participant EN as Engine worker
  participant MG as MongoDB

  UI->>GW: POST /runs {scenarioVersionId, iterations}
  GW->>GW: authorize, enforce limits, build config snapshot, validate schema
  GW->>PG: INSERT runs (queued)
  GW->>MQ: publish job (confirm)
  GW-->>UI: 202 {runId}
  UI->>GW: WS already connected (ticket)
  MQ->>EN: deliver job
  EN->>MG: read run_control, calibration_params, market_stats
  EN->>MQ: run.started
  MQ->>GW: run.started (state queue)
  GW->>PG: UPDATE runs SET status = running
  loop every 250 ms
    EN->>MQ: run.progress
    MQ->>GW: progress queue
    GW-->>UI: WS run.progress
  end
  EN->>MG: insert sample chunks, then summary (commit marker)
  EN->>MQ: run.completed
  EN->>MQ: ack job
  MQ->>GW: run.completed (state queue)
  GW->>PG: UPDATE runs SET status = completed
  GW-->>UI: WS run.completed
  UI->>GW: GET /runs/:id/results
  GW->>MG: read simulation_runs summary
  GW-->>UI: results JSON
```

### 10.2 Worker crash mid-run

```mermaid
sequenceDiagram
  participant MQ as RabbitMQ
  participant W1 as Worker A
  participant W2 as Worker B
  participant MG as MongoDB
  participant GW as Gateway

  MQ->>W1: deliver job (attempt 1)
  W1->>W1: crash (no ack)
  Note over GW: no progress for 60 s, but redelivery is faster
  MQ->>W2: redeliver job (attempt 2, delivery-count = 1)
  W2->>MG: summary exists? no, delete partial chunks
  W2->>W2: recompute (deterministic, same seed)
  W2->>MG: persist chunks, then summary
  W2->>MQ: run.completed, ack
```

If all 3 attempts fail, the message dead-letters to `erm.dead` and the gateway marks the run `failed` with `DELIVERY_LIMIT_EXCEEDED`. If the broker itself is down for long enough, the reaper's `HEARTBEAT_TIMEOUT` or `QUEUE_TIMEOUT` ends the run, so no run stays active forever.

### 10.3 Run state machine

```mermaid
stateDiagram-v2
  [*] --> queued: submit run
  queued --> running: run.started
  queued --> cancelling: cancel request
  queued --> cancelled: run.cancelled
  queued --> failed: publish failed, queue timeout, dead letter
  running --> completed: run.completed
  running --> failed: run.failed or heartbeat timeout
  running --> cancelling: cancel request
  cancelling --> cancelled: run.cancelled
  cancelling --> completed: run.completed before cancel was honored
  cancelling --> failed: run.failed
  failed --> completed: late run.completed after reaper timeout
  completed --> [*]
  cancelled --> [*]
  failed --> [*]
```

| Event | Allowed previous states |
|---|---|
| `run.started` | `queued` |
| `run.completed` | `running`, `cancelling`, `failed` where `error_code IN ('HEARTBEAT_TIMEOUT','QUEUE_TIMEOUT')` |
| `run.failed` | `queued`, `running`, `cancelling` |
| `run.cancelled` | `queued`, `running`, `cancelling` |
| Cancel request | `queued` → writes `run_control` and sets status `cancelling`; `running` → same. Terminal states reject with 409 |

### 10.4 Cancellation

```mermaid
sequenceDiagram
  participant UI as React SPA
  participant GW as Gateway
  participant MG as MongoDB
  participant EN as Engine worker
  participant MQ as RabbitMQ

  UI->>GW: POST /runs/:id/cancel
  GW->>MG: upsert run_control {cancelRequested: true}
  GW->>GW: runs.status = cancelling
  GW-->>UI: 202
  loop timer thread, every 500 ms
    EN->>MG: read run_control
  end
  EN->>EN: cancel token trips, Parallel.For stops at next block boundary
  EN->>MQ: run.cancelled, ack job (no results persisted)
  MQ->>GW: run.cancelled
  GW->>GW: runs.status = cancelled, WS notifies UI
```

If the job is still queued, the worker finds `cancelRequested` immediately after receiving it, emits `run.cancelled`, and acks without computing.

### 10.5 Judge-demo entry and degraded mode

1. `POST /auth/judge-demo` creates an **ephemeral user** (`role=demo`, TTL 24 h), clones the template scenarios for them, and returns a token. Template runs (`is_template = true`) are visible to everyone read-only.
2. The SPA lands on the Overview of the template baseline run. Zero engine involvement, so first paint doesn't depend on compute.
3. If the visitor starts a run, limits for `demo` role apply (≤ 20,000 iterations, 1 concurrent run, 10 runs/hour).
4. `GET /ready` exposes `engineOnline` from the job queue's consumer count (checked with a passive queue declaration). When false, the SPA shows the degraded-mode banner and disables the Run button.
5. A nightly job deletes expired demo users and their runs.

---

## 11. Data Pipeline and Calibration Architecture

### 11.1 Flow

```mermaid
flowchart LR
  subgraph Gateway["Node.js ingestion CLI"]
    X["Extract<br/>source adapters"] --> V["Validate<br/>schema, ranges, dates"]
    V --> C["Clean<br/>dedupe, nulls, winsorize"]
    C --> T["Structural transform<br/>normalize, align, derive net load"]
    T --> L["Load<br/>upsert by natural key"]
  end
  V -. "rejects" .-> Q[("quarantine in raw_ingest")]
  L --> MGc[("MongoDB<br/>clean collections")]
  L --> DQ["dq_reports<br/>ingest_batches"]
  L --> SNAP["create snapshot"]
  SNAP -- "calibrate job" --> MQ[("RabbitMQ")]
  MQ --> CAL["Engine: calibration<br/>returns, vol, correlation,<br/>fits, hold-out checks"]
  CAL --> PARAMS[("calibration_params<br/>market_stats")]
  CAL -- "snapshot.calibrated = true" --> SNAP
```

### 11.2 Source adapter contract

```ts
interface SourceAdapter {
  id: string;                                  // e.g. 'dataco-shipments', 'fred-copper'
  license: { text: string; url: string; retrieved: string };  // filled from the day-1 license check
  extract(): AsyncIterable<RawRecord>;         // streaming; never loads whole files into memory
  schema: ZodSchema<RawRecord>;                // used by the validate stage
  naturalKey(r: CleanRecord): string;          // for idempotent upsert
}
```

One adapter per dataset. Adding a source means adding one file and one entry in `sources/index.ts`.

### 11.3 Stage contracts

| Stage | Input → output | Hard rules |
|---|---|---|
| Extract | Source → `RawRecord` stream | Records the raw payload checksum and retrieval time in `ingest_batches` |
| Validate | `RawRecord` → valid / rejected | **Never drop silently.** Rejects go to quarantine with a reason code; counts feed `dq_reports` |
| Clean | Valid → clean | Dedupe by natural key; per-field documented missing-value policy; winsorize at configured percentile; log before/after statistics |
| Structural transform | Clean → analysis-ready | Unit and timezone normalization, joins, derived fields (e.g., net load = demand − solar − wind). No statistical estimation |
| Load | Analysis-ready → MongoDB | Upsert by natural key inside the batch; idempotent by `ingest_batch_id` |
| Snapshot | Batches → `snapshots` doc | Records batch IDs, checksums, license info; immutable after creation |

### 11.4 Calibration trigger chain

Ingestion finishes → gateway creates the snapshot with `calibrated: false` → publishes a `calibrate` job `{ snapshotId }` → engine fits and writes parameters → sets `calibrated: true` and emits `calibration.<id>.completed` → gateway's state consumer records it. **Run submission refuses snapshots that are not `calibrated`** (`SNAPSHOT_NOT_READY`).

### 11.5 Operational rules

- Ingestion runs as a CLI (`npm run ingest -- --source=<id>`), launched by the admin endpoint as a child process whose status is tracked in `ingest_batches`. A crash leaves a `failed` batch; reruns are safe.
- Raw files that a license forbids redistributing stay out of Git; the repo carries loaders and a manifest (URL, checksum, license) only.
- Pipeline fixtures with planted defects (duplicates, nulls, negative prices) have expected reject counts, asserted in tests.
- Network access happens only here. If a source is unreachable, ingestion fails loudly; nothing at runtime depends on it.

---

## 12. Contract and Interface Governance

Three services in two languages stay consistent through **one contracts package**, not through good intentions.

### 12.1 Sources of truth

| Interface | Canonical definition | Generated / validated in |
|---|---|---|
| REST request/response bodies | Zod schemas in `packages/contracts` | Gateway (runtime validation), web (types + form validation); OpenAPI document generated from the same schemas and served at `/api/v1/docs` (P1) |
| Engine messages (job, events) | **JSON Schema** files in `packages/contracts/schemas/` | Gateway validates before publishing; engine validates on receipt (`Meridian.Engine.Contracts`) |
| Results document | JSON Schema (`results.schema.json`) | Engine validates before persisting; gateway and web types derive from it |
| Error codes | One enum file in contracts | Gateway, engine and web import or mirror it; a test fails if any list drifts |
| Database schemas | SQL migrations, Mongo index scripts | Their own repos folders; owners per Section 8.1 |

### 12.2 Fixtures and contract tests

`packages/contracts/fixtures/` holds canonical sample messages (valid and invalid). CI runs the same fixtures through the TypeScript validators and the C# validators; any disagreement fails the build. This is what stops "works on my machine" integration bugs between Node and .NET.

### 12.3 Versioning rules

- `engineContract` is `MAJOR.MINOR`. **MINOR** adds optional fields. **MAJOR** breaks. The worker rejects unknown majors (`CONTRACT_MISMATCH`) and ignores unknown optional fields.
- The REST API is versioned by path (`/api/v1`). During the competition window, breaking changes are avoided; additive changes only after Nov 6.
- Engine semantic version is recorded on every run (`engine_version`) and shown in the results provenance.

---

## 13. Security Architecture

### 13.1 Assets and trust boundaries

Low-sensitivity data (public datasets, a fictional company, emails and password hashes). The real assets are **availability of the demo** and **integrity of results**. Trust boundaries: internet → Caddy; Caddy → gateway; gateway/engine → stores and broker. Everything behind Caddy sits on a private Docker network; only ports 80/443 are published.

### 13.2 Threats and controls (STRIDE-oriented)

| Threat | Example | Control |
|---|---|---|
| **Spoofing** | Forged or stolen token; WebSocket hijack | Signed JWT (HS256 with a long random secret, or RS256), 1 h expiry; WS connects with single-use 30 s ticket (R2); Argon2id password hashing |
| **Tampering** | Modified scenario config to crash the engine; tampered job message | Server-side schema validation of every config; engine re-validates; broker reachable only inside the private network with per-service credentials |
| **Repudiation** | "I never started that run" | `audit_log` for auth events, scenario writes, run starts/cancels (user, time, entity) |
| **Information disclosure** | User A reads user B's results or live events | Ownership check on every run/scenario endpoint; WS delivery filtered by owner; template runs flagged read-only public; no verbose errors in responses |
| **Denial of service** | Flooding `POST /runs`; giant iteration counts; huge payloads | Per-user and per-IP rate limits, iteration cap, concurrent-run cap, global queue-depth cap, body size limit, engine wall-clock timeout |
| **Elevation of privilege** | Viewer starts runs; demo user edits shared entities | Role checks in route metadata; demo users operate on cloned data; admin routes (`/data/ingest`) require `admin` |
| **Supply chain** | Malicious dependency | Lockfiles committed; `npm audit`, `dotnet list package --vulnerable` in CI; minimal dependencies in the engine |

### 13.3 Least-privilege accounts

| Account | Permissions |
|---|---|
| PostgreSQL `app_gateway` | CRUD on application tables; no DDL, no superuser. Migrations use a separate `app_migrator` role |
| MongoDB `gateway` | `readWrite` on ingestion, snapshot, control and result-read collections (custom role) |
| MongoDB `engine` | Read on clean-data collections and `snapshots`; write on `calibration_params`, `market_stats`, `simulation_*`, `run_progress`; field-level update on `snapshots.calibrated` via a narrow update path in code |
| RabbitMQ `gateway` | Publish to `erm.jobs`; consume `erm.events.state`, `erm.events.progress.*`, `erm.dead`; configure only its exclusive queues |
| RabbitMQ `engine` | Consume `erm.sim.jobs`, `erm.calib.jobs`; publish to `erm.events` |

MongoDB custom roles are per-collection capable; if time is short, use two database users with `readWrite` on the same database and keep the rule in code review. Record the shortcut in Section 20.

### 13.4 Transport and headers

- HTTPS everywhere via Caddy (automatic certificates); HSTS enabled; WebSocket over WSS.
- Response headers: `Content-Security-Policy: default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- No third-party scripts, fonts or analytics, which also supports NFR-PRIV-01 and makes the CSP strict.
- CORS: not needed in single-origin mode; if split hosting is used, an allowlist of the exact frontend origin.

### 13.5 Secrets and configuration

All secrets via environment variables injected at deploy time; `.env.example` is committed, `.env` is git-ignored; CI uses encrypted repository secrets; the JWT secret and database passwords are rotated once before the public launch. **Never log tokens, passwords, tickets, or connection strings** (logger redaction list in `infra/logger.ts`).

### 13.6 Responsible-use controls (tie to NFR-RAI-01)

The limitations banner, the assumption registry and the "not financial advice" notice are architectural elements, not copy: the results API always includes `provenance` (snapshot, engine version, seed, assumption IDs used) and the SPA refuses to render a results screen without rendering the banner component.

---

## 14. Reliability and Failure Handling

### 14.1 Failure modes and responses

| Failure | Detection | User-visible effect | Automated response |
|---|---|---|---|
| Engine worker crashes mid-run | Broker connection drop; no ack | Run continues from another worker or is retried | Redelivery up to the delivery limit (Section 9.4); idempotent recompute |
| All workers down | Queue has 0 consumers (`/ready.engineOnline = false`) | Banner, Run disabled, template results still viewable | Reaper times out `queued` runs after 10 min |
| RabbitMQ down | Publisher confirm fails / connection error | `POST /runs` returns 503 | Run marked `failed (PUBLISH_FAILED)`; services reconnect with backoff |
| MongoDB down | Driver errors; `/ready` fails | Results and methods unavailable; entity editing still works | Worker nacks with requeue (transient); gateway returns 503 on affected routes |
| PostgreSQL down | Pool errors; `/ready` fails | Login and edits fail | Gateway returns 503; workers unaffected (no PG dependency) |
| Gateway restarts during a run | Process exit | WebSocket drops, then reconnects | Run unaffected; client resyncs with `GET /runs/:id`; durable state queue holds events meanwhile |
| Browser tab closed mid-run | Socket closed | None; user returns later | Results persisted regardless of any viewer |
| Duplicate / out-of-order events | `seq` and conditional updates | None | Ignored safely (ADR-015) |
| Poisoned job (invalid or malformed) | Schema validation | Run fails quickly with a clear code | Dead-letter immediately; no retries |
| Result persist partially fails | Mongo bulk error | Run fails with `PERSIST_FAILED` after retries | Summary doc absent, so the run never appears completed (commit marker, Section 9.5) |
| Slow client | `bufferedAmount` above threshold | Progress bar updates less often | Progress events dropped for that socket |
| Host reboot | Container restart policy | Brief outage | `restart: unless-stopped`; stores on named volumes; broker definitions reloaded |

### 14.2 Timeouts, retries, backoff

| Call | Timeout | Retry |
|---|---|---|
| Gateway → PostgreSQL query | 5 s | None for writes; one retry for idempotent reads |
| Gateway → MongoDB read | 5 s | One retry |
| Publish to RabbitMQ (confirm) | 3 s | One retry, then 503 |
| Engine → MongoDB bulk write | 20 s | 2 retries with 500 ms / 2 s backoff, then `PERSIST_FAILED` |
| Engine run wall clock | 120 s (configurable) | None; `RUN_TIMEOUT` |
| AMQP/Mongo/PG reconnect | n/a | Exponential backoff 0.5 s → 15 s, jittered, indefinitely |

### 14.3 Startup ordering and readiness

`docker compose` health checks gate startup: stores and broker healthy → gateway migrations and index creation → gateway ready → engine ready → Caddy routes traffic. Each service refuses to report `/ready` until its own dependencies are reachable, and re-evaluates continuously after that.

### 14.4 Backup and recovery (sized for a competition demo)

| Item | Approach | Target |
|---|---|---|
| Databases | Dump PostgreSQL and MongoDB before every deploy and again at the Nov 8 freeze; store off-host | Loss window: since last dump |
| Rebuild from scratch | `compose up` + migrations + `seed:*` + ingestion from manifests + calibration + regenerate template runs | **Under 30 minutes**, rehearsed once before Nov 6 |
| Template runs | Also exported as JSON in a release asset | Demo viewable even if both stores need rebuilding |
| Last-resort fallback | Recorded video (PRD §16) | Always available |

---

## 15. Observability

### 15.1 Logging

Structured JSON to stdout in all three services; the platform (Docker logging driver) collects it. Fields:

```json
{ "ts": "2026-11-05T14:02:11.482Z", "level": "info", "service": "engine",
  "event": "run.completed", "runId": "r_01J…", "traceId": "t_8f2c…", "userId": "u_42",
  "computeMs": 812, "persistMs": 340, "iterations": 10000, "msg": "run finished" }
```

Rules: one log line per state transition and per request completion; `runId` and `traceId` on everything run-related; `traceId` is created by the gateway at `POST /runs`, carried in the AMQP `x-trace-id` header, and logged by the engine. Debugging a run is `grep runId` across the three streams. Redaction per Section 13.5.

### 15.2 Metrics (P1; log-derived is acceptable for P0)

| Metric | Source |
|---|---|
| `http_request_duration_seconds` (by route, status) | Gateway |
| `runs_total` by terminal status; `run_duration_seconds` (queue wait, compute, persist) | Gateway from events; engine timings |
| `queue_depth`, `queue_consumers` | Gateway poll of passive queue declare |
| `ws_connections`, `ws_dropped_progress_total` | Gateway |
| `engine_iterations_per_second` | Engine |
| `ingest_rows_in/out/rejected` | Ingestion CLI |

Exposed at `/metrics` (Prometheus text format, internal network only) so a dashboard can be added without code changes.

### 15.3 Health endpoints

| Endpoint | Meaning | Used by |
|---|---|---|
| `GET /health` | Process is alive | Container restart policy |
| `GET /ready` | PG, Mongo, RabbitMQ reachable; `engineOnline`; migration complete | Compose startup gating, SPA degraded-mode logic, uptime monitor |
| Engine `/health`, `/ready` (internal port) | Process / Mongo + broker connected | Compose healthcheck |

### 15.4 Uptime monitoring

An external monitor (any free tier) pings `/ready` every 5 minutes from before submission through Nov 30 and alerts the team chat. Keep-alive behavior also prevents host idle-sleep on platforms that have it.

---

## 16. Deployment Architecture

### 16.1 Topology

```mermaid
flowchart TB
  U["Browser"] -->|"HTTPS / WSS"| CADDY
  subgraph VM["Single VM, Docker Compose (target: 2 vCPU, 4 GB)"]
    CADDY["caddy:2<br/>TLS, static SPA, reverse proxy"]
    GW["gateway (Node)"]
    EN["engine (.NET worker)"]
    MQ["rabbitmq"]
    PG["postgres"]
    MG["mongo"]
    CADDY --> GW
    GW --> PG
    GW --> MG
    GW <--> MQ
    EN <--> MQ
    EN --> MG
  end
  MON["External uptime monitor"] --> CADDY
```

Alternative if the VM is short on memory or storage: replace the `postgres` and `mongo` containers with managed free tiers, and keep everything else unchanged (connection strings are the only difference).

### 16.2 Compose skeleton (`infra/docker-compose.yml`)

```yaml
services:
  caddy:
    image: caddy:2
    ports: ["80:80", "443:443"]
    environment: [DOMAIN]
    volumes:
      - ./caddy/Caddyfile:/etc/caddy/Caddyfile:ro
      - ../apps/web/dist:/srv/web:ro
      - caddy_data:/data
    depends_on: { gateway: { condition: service_healthy } }
    networks: [edge, backend]
    restart: unless-stopped

  gateway:
    build: ../apps/gateway
    environment:
      NODE_ENV: production
      PORT: 3000
      DATABASE_URL: ${DATABASE_URL}
      MONGO_URL: ${MONGO_GATEWAY_URL}
      AMQP_URL: ${AMQP_GATEWAY_URL}
      JWT_SECRET: ${JWT_SECRET}
      MAX_ITERATIONS: 100000
      INSTANCE_ID: gw-1
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 10s
      timeout: 3s
      retries: 5
    depends_on:
      postgres: { condition: service_healthy }
      mongo: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    networks: [backend]
    restart: unless-stopped

  engine:
    build: ../engine
    environment:
      MONGO_URL: ${MONGO_ENGINE_URL}
      AMQP_URL: ${AMQP_ENGINE_URL}
      MAX_PARALLELISM: 3
      RUN_TIMEOUT_SECONDS: 120
      BLOCK_SIZE: 1000
    depends_on:
      mongo: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    networks: [backend]
    restart: unless-stopped
    # scale with: docker compose up -d --scale engine=2

  rabbitmq:
    image: rabbitmq:4-management
    volumes:
      - ./rabbitmq/definitions.json:/etc/rabbitmq/definitions.json:ro
      - ./rabbitmq/rabbitmq.conf:/etc/rabbitmq/rabbitmq.conf:ro
      - rabbit_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 10
    networks: [backend]
    restart: unless-stopped

  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: meridian
      POSTGRES_USER: ${PG_ADMIN_USER}
      POSTGRES_PASSWORD: ${PG_ADMIN_PASSWORD}
    volumes: [pg_data:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${PG_ADMIN_USER} -d meridian"]
      interval: 10s
      retries: 10
    networks: [backend]
    restart: unless-stopped

  mongo:
    image: mongo:7
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD}
    volumes:
      - mongo_data:/data/db
      - ./mongo/init.js:/docker-entrypoint-initdb.d/init.js:ro
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      retries: 10
    networks: [backend]
    restart: unless-stopped

networks:
  edge: {}
  backend: {}
volumes: { caddy_data: {}, rabbit_data: {}, pg_data: {}, mongo_data: {} }
```

Only Caddy publishes ports. `MAX_PARALLELISM: 3` leaves one core of a 4-core machine for the broker, stores and gateway; set it to `cores − 1`.

### 16.3 Caddyfile skeleton

```
{$DOMAIN} {
  encode zstd gzip
  header {
    Strict-Transport-Security "max-age=31536000"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "no-referrer"
    Content-Security-Policy "default-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'"
  }
  handle /api/* { reverse_proxy gateway:3000 }
  handle /ws    { reverse_proxy gateway:3000 }
  handle {
    root * /srv/web
    try_files {path} /index.html
    file_server
  }
}
```

### 16.4 Configuration reference

| Variable | Service | Purpose | Example / default |
|---|---|---|---|
| `DATABASE_URL` | gateway | PostgreSQL connection | `postgres://app_gateway:***@postgres:5432/meridian` |
| `MONGO_URL` / `MONGO_GATEWAY_URL` | gateway | Mongo (gateway role) | `mongodb://gateway:***@mongo:27017/meridian` |
| `MONGO_ENGINE_URL` | engine | Mongo (engine role) | `mongodb://engine:***@mongo:27017/meridian` |
| `AMQP_GATEWAY_URL`, `AMQP_ENGINE_URL` | gateway, engine | Broker with per-service users | `amqp://gateway:***@rabbitmq:5672` |
| `JWT_SECRET`, `JWT_TTL_SECONDS` | gateway | Token signing and lifetime | long random value; 3600 |
| `DEMO_TTL_HOURS` | gateway | Ephemeral demo-user lifetime | 24 |
| `MAX_ITERATIONS` | gateway | Run cap | 100000 |
| `MAX_PARALLELISM` | engine | Cores for `Parallel.For` | cores − 1 |
| `RUN_TIMEOUT_SECONDS`, `BLOCK_SIZE` | engine | Wall-clock guard; scheduling unit | 120; 1000 |
| `LOG_LEVEL`, `INSTANCE_ID`, `DOMAIN` | all / gateway / caddy | Operations | `info`; `gw-1`; the public hostname |

### 16.5 CI/CD

| Stage | Trigger | Steps | Gate |
|---|---|---|---|
| **PR checks** | Every pull request | Lint and typecheck (web, gateway); `dotnet build` with analyzers; unit tests (gateway, web, `Core.Tests` incl. determinism and statistical tests); contract tests (TS + C# on shared fixtures); dependency audits | All green to merge |
| **Integration** | Merge to `main` | `compose up` test stack; integration tests (queue → engine → Mongo → gateway); Playwright E2E for judge demo → run → results → compare | Green to deploy |
| **Build and publish** | Merge to `main` | Build images; tag with commit SHA; push to a registry | Images exist |
| **Deploy** | Manual approval after Integration | SSH to the VM: dump databases; `docker compose pull && up -d`; migrations auto-run | `/ready` green |
| **Smoke** | After deploy | Script starts a 2,000-iteration run through the public URL and asserts completion and result schema | Pass, or roll back |
| **Release** | Manual | Tag `v1.0-submission` on the exact commit used in the deck and video | Tag exists |

**Rollback:** redeploy the previous image tags (retained in the registry) and, if a migration was involved, restore the pre-deploy dump. Migrations are written to be backward compatible for one release, which makes image-only rollback the common case.

---

## 17. Scalability and Capacity

### 17.1 Load assumptions (competition scale)

| Dimension | Assumption |
|---|---|
| Concurrent visitors | Tens |
| Concurrent runs | ≤ 5 (hard cap per Section 6.4) |
| Run size | 10,000 default, ≤ 100,000 max |
| Results per run | ~0.6 MB of samples at 10k iterations; summary document ≪ 1 MB |
| WebSocket events | 4 Hz × active runs ≈ 20 messages/s peak |

Capacity is comfortable for this scale on one 2 vCPU / 4 GB VM. The numbers to verify with load tests are engine throughput under concurrency and memory headroom, not request rate.

### 17.2 Bottleneck map

| Resource | Likely bottleneck? | Evidence to collect |
|---|---|---|
| Engine CPU | Only at 100k iterations with several concurrent runs | BenchmarkDotNet + k6 |
| Persistence (bulk insert, serialization) | **Most likely dominant** at 10k iterations | `computeMs` vs `persistMs` in logs |
| MongoDB free-tier storage | Possible if retention is ignored | TTL on samples (14 days); monitor collection sizes |
| Gateway event loop | Unlikely | Event loop lag metric |
| Browser rendering | Possible with raw arrays | Binned data rule (Section 5.4) |

### 17.3 Scale-out levers (in the order we'd pull them)

1. **More workers:** `--scale engine=N`. Jobs distribute automatically (prefetch 1, competing consumers). No code change.
2. **Vertical:** more cores to the engine host; raise `MAX_PARALLELISM`.
3. **Persist less:** store samples at lower precision or only for selected metrics; keep histograms and quantiles in the summary.
4. **More gateways:** works for REST. Two caveats are already designed for (progress feed per instance, durable shared state queue) and one is not: the **ticket store is in-memory**, so multi-instance needs it moved to MongoDB with a TTL index. Logged in Section 20.
5. **Managed stores** with higher tiers.

---

## 18. Repository Structure and Engineering Conventions

### 18.1 Monorepo layout

```
meridian/
  apps/
    web/                    React SPA
    gateway/                Node.js API + ingestion CLI
  packages/
    contracts/              zod schemas, JSON Schemas, fixtures, error codes
  engine/                   .NET solution (Section 7.1)
  infra/
    docker-compose.yml  caddy/Caddyfile  rabbitmq/{definitions.json,rabbitmq.conf}
    mongo/init.js  postgres/migrations/  scripts/ (seed, backup, smoke)
  data/
    manifests/              source URL, checksum, license per dataset (no raw files if license forbids)
  docs/
    prd.md  architecture.md  data-sources.md  validation/  adr/
  .github/workflows/        pr.yml  main.yml  deploy.yml
  README.md                 10-minute quickstart (NFR-MAINT-01)
```

### 18.2 Working agreements

| Topic | Rule |
|---|---|
| Branching | Trunk-based; short-lived feature branches; PRs required, one reviewer, CI green |
| Commits | Imperative subject, reference the requirement ID where relevant (`FR-SIM-06: add determinism test`) |
| Style | ESLint + Prettier (TypeScript); .NET analyzers + `dotnet format`; CI-enforced |
| Config | Environment variables only; one parsing module per service with schema validation; fail fast on missing values |
| Docs | Architecture changes touch `docs/architecture.md` in the same PR; significant decisions get an ADR row (Section 20) |
| Definition of done | PRD §13: implemented, tested where meaningful, visible on the deployed environment, documented |
| Math changes | Any change in `Engine.Core` requires the full statistical test suite and a re-run of the benchmark; regenerate template runs afterwards |
| Freeze | Nov 8, 6 pm. After that: bug fixes only, each with a one-line note in the decision log |

---

## 19. Extensibility: How P1 and P2 Features Slot In

| Feature | Where it plugs in | Work required | Does it disturb existing results? |
|---|---|---|---|
| **Energy module (P1)** | New `EnergyModule : IRiskModule` with its own `StreamId`; registered in the engine's module list; calibration step adds energy parameters; new events unchanged | One class, one registration line, one calibration step, config fields (optional in contract MINOR bump), `Energy` screen | No. Counter-based draws mean existing modules' draws are unchanged |
| **ML lead-time baseline (P1)** | `ILegModel` interface supplying conditional `(μ, σ)` per leg. Default implementation reads group fits. ML implementation loads quantile-regression coefficients (or an ML.NET model) stored in `calibration_params.mlModel` | Training in the calibration job; one interface implementation; toggle in the scenario config | Only when the toggle is on |
| **Sensitivity tornado (P1)** | Gateway submits 2×K derived runs with the **same seed** (common random numbers); aggregates ΔVaR | Gateway-side batch orchestration; no engine change | No |
| **72-hour grid forecast (P2)** | New job type `forecast` on routing key `forecast`, new queue and consumer; separate result collection | New consumer + module reusing `Draws` | No |
| **Adaptive iteration count (P2)** | Stopping rule in `SimulationRunner`, evaluated at fixed block checkpoints over the **contiguous prefix** of completed blocks, then results truncated to the chosen N | Runner change; remains deterministic because the decision depends only on prefix statistics | Changes N, not the draws |
| **Student-t tails (P2)** | Alternative transform in `Draws` (normal and chi-square draws from stable addresses) | Small `Core` change; flag in config | Only when selected |
| **PDF brief (P2)** | Client-side print stylesheet from the results view (avoids a headless-browser dependency) | Frontend only | No |
| **LLM narrative (P2, optional)** | Gateway `narrative` module calling an external model with numeric facts only; deterministic template remains the default and fallback | Feature flag; guardrail that numbers in text must match the results document | No |

Extension rule of thumb: if a change requires editing more than one existing module's math, the abstraction has leaked. Raise it before coding.

---

## 20. Decision Log, Tech Debt and Open Items

### 20.1 Readiness gates (tie to PRD timeline)

| Gate | Date | Must be true |
|---|---|---|
| **G1 Vertical slice** | Mon Nov 2 | A script runs: ingested data → calibration → simulation → results in MongoDB; determinism test passes locally |
| **G2 Messaging decision** | Wed Nov 4 | Run triggered via API with live progress through RabbitMQ, **or** the SSE fallback is chosen and implemented behind the same interfaces |
| **G3 Deployed P0** | Fri Nov 6 | Public URL: judge demo, run, compare, methods; degraded-mode banner demonstrated by stopping the engine; contract and E2E tests green; cut-line review done |
| **G4 Freeze** | Sun Nov 8, 6 pm | Tag created; backups taken; template runs regenerated; rebuild-from-scratch rehearsal completed |

### 20.2 Decision log

| Date | Decision | Owner | Notes |
|---|---|---|---|
| 2026-10-29 | Baseline architecture v1.0 (ADR-001 to ADR-015, refinements R1 to R7) | [TBD] | This document |
| | | | Add rows as decisions change; reference ADR IDs |

### 20.3 Known shortcuts and tech debt (accepted for the competition window)

| Item | Why accepted | Fix if the project continues |
|---|---|---|
| In-memory WebSocket ticket store | Single gateway instance | Move to MongoDB TTL collection or Redis |
| Mongo roles possibly coarse (two DB users) | Time | Per-collection custom roles (Section 13.3) |
| Single-node RabbitMQ and databases | Cost and time | Replicated brokers and stores, managed services |
| Gateway-side nightly cleanup via in-process timer | No scheduler | Dedicated scheduled job |
| Metrics derived from logs for P0 | Time | Prometheus + dashboards (Section 15.2) |
| HS256 JWT with a shared secret | Single issuer/verifier | RS256 with key rotation |
| One systemic factor for cross-module dependence | Scope | Regional/sector factors, richer copulas (see PRD §7.8) |

### 20.4 Open items to settle on day one

1. Hosting provider and VM size (confirm always-on, WebSocket-capable, at least 2 GB RAM free for the stack).
2. Managed vs containerized databases for the demo.
3. .NET version (current LTS) and Node LTS; pin both in `global.json` / `.nvmrc` and Dockerfiles.
4. Gateway HTTP framework (Fastify recommended for built-in schema validation hooks; Express acceptable).
5. ULID library for run IDs, and the seed type convention (decimal string in JSON, 64-bit in storage).
6. Final data-source choices after the license checks (PRD §9.1), since they determine calibration groups and the ingestion adapters.

*End of document.*
