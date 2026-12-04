# Product Requirements Document: Meridian ERM Suite

**Macro-Economic Enterprise Risk Platform, built for the DATANOVA 2026 Global Data-thon**

| Field | Value |
|---|---|
| Version | 1.1 (aligned with architecture.md v1.0; see change log, Section 19.4) |
| Date | October 29, 2026 |
| Product codename | Meridian ERM Suite (placeholder, rename freely) |
| Target track | Operations Research & Decision Intelligence (fallback: Open Innovation) |
| Submission venue | Devpost: datanova-2026-global-data-thon.devpost.com |
| Hard deadline | **Nov 10, 2026, 5:00 pm EST** (Nov 11, 3:30 am IST, 22:00 UTC). Internal target: submit Nov 9. |
| Owner / team | [TBD: fill in names and roles, see Section 15.2] |
| Companion document | `architecture.md` v1.0 (technical design; its Section 1.3 lists the refinements folded into this version) |

---

## 1. Executive Summary

### 1.1 Vision

Meridian turns three streams of real-world uncertainty (supply delays, energy costs, market moves) into one number an executive can act on: **how much of this quarter's earnings is at risk, and what should we do about it.**

### 1.2 What we're building

A distributed risk-simulation platform for a multinational manufacturer. A C#/.NET Monte Carlo engine runs 10,000+ correlated scenarios in parallel. A Node.js gateway handles auth, orchestration and live progress. React renders the results as an executive dashboard. PostgreSQL holds structured business entities; MongoDB absorbs raw data, calibration artifacts and simulation output.

Three risk modules feed one aggregator:

1. **Supply Chain Resilience:** probability that orders arrive on time, tail risk on lead time, recommended order-release dates.
2. **Energy Cost & Grid Stress:** quarterly energy-cost exposure driven by net-load stress, with a 72-hour operational forecast as a stretch goal.
3. **Financial / ERM Aggregation:** market-risk factors simulated with Geometric Brownian Motion, combined with the operational shocks into Earnings-at-Risk, VaR and CVaR.

### 1.3 What makes it different from a typical data-thon entry

| Differentiator | Why it matters to judges |
|---|---|
| Modules are linked by a one-factor Gaussian copula anchored on observable market stress, so bad markets raise disruption odds in the same iteration | Analytical rigor, originality. Most entries treat risks as independent. |
| Every distribution is calibrated on real public data and validated (hold-out quantile coverage, KS tests, VaR backtest) | Data & Analytical Rigor (15%) |
| A decision layer, not just charts: recommended release date for a target service level, mitigation what-ifs with delta-VaR | Problem Relevance, Impact (30% combined) |
| Production-style architecture: queue-driven workers, deterministic seeded runs, WebSocket progress | Technical Implementation (25%) |

### 1.4 Out of scope for this document

Real customer data, multi-tenant billing, regulatory reporting (Basel/Solvency), and anything that presents output as financial advice.

---

## 2. Competition Context and Constraints

Source: Devpost challenge page and datanovathon.com, both retrieved Oct 29, 2026. **The two sources disagree in places. Plan against the stricter one.**

### 2.1 Facts that drive the plan

| Item | Devpost (where we submit) | datanovathon.com (organizer site) |
|---|---|---|
| Final deadline | Nov 10, 2026, 5:00 pm EST | "Final submission 25 Nov"; Round 1 evaluation until 10 Nov; Round 2 until 25 Nov; closing ceremony 30 Nov |
| Who can enter | Students only; team required; companies and professional organizations excluded | Students, researchers, developers, professionals; individual or team |
| Fee | Not stated | ₹100 INR per participant, collected on Unstop |
| What to build | Pick a track on the site, open its problem statement, build a working model | Problem statements load dynamically on the site; "Problem Statement Deadline" is **Oct 30** |
| What to submit | **1) PPT, 2) working demo link, 3) optional video** | "Solution, documentation, presentation, supporting material" |
| Prizes | $1,000 / $500 / $250 (cash plus tool subscriptions) | Same |
| Scoring | Weighted criteria (below) | "Weights to be confirmed" |

### 2.2 Judging criteria (Devpost) and how the product answers each

| Criterion | Weight | What Meridian demonstrates | Key requirements |
|---|---|---|---|
| Technical Implementation | 25% | Parallel engine, queue-based orchestration, two-store data design, live progress, deployed demo | FR-SIM-*, FR-SC-*, FR-FIN-*, NFR-PERF-* |
| Innovation & Originality | 20% | Copula-linked cross-domain simulation; decision layer; assumption registry | FR-FIN-03, FR-SCN-04, FR-DATA-07 |
| Problem Relevance | 15% | Concrete executive question, mapped to a released problem statement and track | Section 3, FR-UI-02 |
| Data & Analytical Rigor | 15% | Real datasets, documented cleaning pipeline, calibration, validation, convergence reporting | FR-DATA-*, Section 7, Section 13 |
| Impact & Feasibility | 15% | Quantified mitigation benefit, scalable architecture, honest limitations | FR-SCN-03, FR-UI-06, Section 7.8 |
| Presentation & Documentation | 10% | 12-slide deck, clean README, 3-minute video, one-click judge demo | Section 16 |

Effort allocation follows these weights, so roughly 25% of build effort goes to engine and architecture quality, and presentation gets a protected time block even though it scores lowest.

### 2.3 Unresolved discrepancies (act on these first)

1. **Deadline:** Nov 10 (Devpost) vs Nov 25 (organizer site). Assume Nov 10 until organizers confirm in writing.
2. **Eligibility:** "Students only" on Devpost. Confirm every team member qualifies before investing time.
3. **Problem statement:** the site lists statements dynamically and I couldn't read them. The product must be mapped to one before submission (Section 3.4).
4. **Registration:** register on both Devpost and Unstop unless organizers say otherwise. Email contact@datanovathon.com with the three questions above today.
5. **Post-deadline edits:** ask whether submissions can be updated between Nov 10 and Nov 25. If yes, P1/P2 features can ship during Round 2.

---

## 3. Problem Statement, Users and Reference Scenario

### 3.1 The problem

Enterprise risk is still reported in silos. Procurement computes lead-time buffers from averages. Facilities teams budget energy at last year's rate. Treasury runs market VaR on a portfolio that has no link to the factory floor. The CFO then gets three disconnected numbers and no way to know that a port disruption, a heat wave and an equity sell-off tend to arrive together.

Deterministic plans ("Task A 5 days + Task B 4 days = 9 days") hide the tail. The tail is where earnings miss.

### 3.2 Personas

| Persona | Goal | Pain today | Primary screens |
|---|---|---|---|
| **Chief Risk Officer / CFO** (primary) | Know quarterly earnings-at-risk and the top drivers; compare mitigations | Siloed, average-based numbers | Executive Overview, Compare |
| **Supply Chain Planner** | Hit delivery deadlines at a target confidence; set safety buffers | Fixed lead times; no tail view | Supply Chain, Scenario Builder |
| **Facilities & Energy Manager** | Budget energy; anticipate grid-stress pricing | Static tariffs; surprise price spikes | Energy |
| **Competition judge** (evaluation persona) | Understand the problem, verify rigor, see it work in under 5 minutes | Cold demos, dead links, opaque methods | One-click demo, Data & Methods |

### 3.3 Reference scenario (fictional company)

All demos use **Halcyon Components Ltd**, a fictional mid-size electronics manufacturer. Company structure and exposures are **illustrative, clearly labeled synthetic inputs**. Risk behavior comes from real public data.

| Element | Illustrative default (all editable) |
|---|---|
| Plants | 2 US plants, one in ERCOT (Texas), one in CAISO (California), matching grid regions with public hourly data |
| Suppliers | ~12 suppliers in ~6 countries |
| BOM | ~40 parts, 2 product families, 3 to 4 tiers |
| Orders | ~25 customer orders in the quarter, each with a deadline and a late-delivery penalty |
| Treasury | A modest cash portfolio held in an equity-index ETF proxy |
| Market exposures | Copper (raw material), EUR/USD (FX), equity index (treasury) |

### 3.4 Mapping to the official problem statement

Before Nov 1, the team lead reads the released problem statements and records the match here:

| Field | Value |
|---|---|
| Chosen statement ID / title | [TBD] |
| Track | [TBD; default Operations Research & Decision Intelligence] |
| Required technologies or restrictions | [TBD] |
| Required datasets (if provided) | [TBD] |
| Gaps between statement and this PRD | [TBD; adjust Section 5 scope accordingly] |

If no statement fits, submit under **Open Innovation** and say so explicitly in the deck.

---

## 4. Goals, Non-Goals and Success Metrics

### 4.1 Goals

- G1. Deliver a deployed, working demo that answers one executive question end to end from real data.
- G2. Show defensible quantitative methods with visible validation.
- G3. Show decisions, not just distributions.
- G4. Score on every criterion in Section 2.2, with no zero-effort category.

### 4.2 Non-goals

- Real-time market data feeds or trading integration.
- Production-grade multi-tenancy, SSO, or compliance certification.
- Mobile-first UX (desktop and tablet only).
- Fat-tail or regime-switching models (documented as future work).
- Any claim that outputs constitute investment, legal or financial advice.

### 4.3 Success metrics

| Metric | Target | How measured |
|---|---|---|
| Submission complete (PPT, live demo link, video) before deadline | 100% | Checklist, Section 16.1 |
| Demo uptime from submission through Nov 30 | ≥ 99% | External uptime monitor |
| Time for a judge to see first insight | ≤ 60 s from opening the link | Timed dry run with a non-team member |
| Engine speed, P0 model, 10,000 iterations | ≤ 3 s on 4 vCPU | BenchmarkDotNet |
| Engine speed, 100,000 iterations | ≤ 20 s | BenchmarkDotNet |
| Click-to-first-chart at 10,000 iterations | ≤ 5 s | E2E timing |
| Reproducibility | Identical results for same seed, data snapshot and engine version, regardless of thread count | Automated test |
| Lead-time P90 coverage on hold-out data | 90% ± 3 points | Calibration report |
| VaR backtest (market component) | Kupiec POF p > 0.05 | Backtest notebook/report |
| VaR99 convergence at default N | Monte Carlo standard error < 2% of estimate | Batch-means report |

(Speed targets are goals to verify, not measured results.)

---

## 5. Scope and Release Tiers

Thirteen calendar days remain. Scope is tiered so that cutting is a decision made on Nov 6, not a surprise on Nov 9.

| Tier | Meaning | Contents |
|---|---|---|
| **P0 Must ship** | Without these the submission fails or looks hollow | Auth + one-click judge demo; ingestion pipeline with real supply and market data; calibration; Supply Chain module; Market factors (GBM + Cholesky); Financial aggregator with EaR/VaR/CVaR; one-factor copula linking; queue-based orchestration with live progress; Executive, Supply Chain, Run Monitor, Compare, Data & Methods screens; PostgreSQL + MongoDB; deployed demo; deck, README, validation report |
| **P1 Should ship** | Raises the score materially; cut in this order if time runs out, last item first | (1) Energy module, quarterly cost feed; (2) ML lead-time baseline (quantile regression); (3) Sensitivity tornado; (4) Energy screen; (5) Decision panel mitigation library |
| **P2 Could ship** | Roadmap slides if not built | 72-hour grid-stress forecast and pricing alerts; adaptive iteration count; antithetic variates; Student-t tails; PDF report export; template narrative → LLM narrative |

**Cut line:** at end of day Nov 6, anything P1 not demonstrably working on the deployed environment moves to the roadmap slide. Nothing new starts after Nov 8.

**Fallback rule for orchestration:** if RabbitMQ integration is not working by end of day Nov 4, replace it with direct HTTP job submission plus Server-Sent Events for progress behind the same internal interface, and log it as tech debt.

---

## 6. Functional Requirements

Priority key: P0 / P1 / P2 as defined in Section 5. Every requirement has an acceptance criterion a teammate can verify without asking the author.

### 6.1 Authentication and access (Node.js)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-AUTH-01 | Email + password registration and login; passwords hashed with Argon2id (or bcrypt cost ≥ 12) | P0 | Plaintext passwords never stored or logged; login returns a signed JWT |
| FR-AUTH-02 | **One-click "Judge demo" entry** that creates an **ephemeral demo user** (role `demo`, expires after 24 h), clones the template scenarios for them, and lands on a pre-computed template run | P0 | From landing page to populated Executive Overview in ≤ 2 clicks, no signup; visitors never see each other's scenarios or runs; template runs are shared and read-only |
| FR-AUTH-03 | Roles: `admin`, `analyst`, `viewer` (plus `demo`, see FR-AUTH-05) | P1 | Viewers can't start runs or edit scenarios; enforced server-side |
| FR-AUTH-04 | Rate limits: ≤ 3 concurrent runs per user, ≤ 100,000 iterations per run, 60 API requests/min/user, global queue-depth cap | P0 | Exceeding returns HTTP 429 (or 503 for the queue cap) with a clear message |
| FR-AUTH-05 | `demo` role limits: ≤ 20,000 iterations per run, 1 concurrent run, 10 runs/hour, no entity or template edits; expired demo users and their runs are deleted by a nightly job | P0 | Limits enforced server-side; cleanup verified in a test |

### 6.2 Data ingestion, cleaning and calibration

This is the "data" in Data-thon. It gets its own visible pipeline and its own screen.

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-DATA-01 | Ingest real historical data: supply/shipping history, market prices (copper proxy, EUR/USD, equity index ETF), and (P1) hourly weather and grid demand/generation | P0 (P1 for weather/grid) | Each source has a loader script, a recorded source URL, license note and retrieval date |
| FR-DATA-02 | Pipeline stages: extract → validate → clean → transform → load, each logging row counts in and out | P0 | A `dq_reports` document per batch shows counts, rejects with reasons |
| FR-DATA-03 | Validation rules: schema/type checks, date monotonicity, non-negative prices, plausible-range checks on lead times | P0 | Violations are quarantined, never silently dropped; reject counts visible in UI |
| FR-DATA-04 | Cleaning: de-duplication, missing-value handling documented per field, outlier treatment (winsorize at configurable percentile) with before/after summary stats | P0 | Cleaning report shows before/after mean, std, P99 for each cleaned field |
| FR-DATA-05 | Transformations, split by owner. **Structural** (Node): unit/timezone normalization, joins, derived fields such as net load. **Statistical** (inside the .NET calibration job): log returns, annualized volatility, correlation matrix (checked for positive-definiteness, nearest-PD repair if needed), lead-time grouping by shipping mode/region | P0 | Matrix passes Cholesky; repair events are logged |
| FR-DATA-06 | **Calibration job** (runs in the C# service): fit lead-time distributions per group (lognormal primary; Weibull and gamma as comparators), compute AIC and KS statistic, persist best fit to `calibration_params` | P0 | Per-group fit plot (histogram + fitted PDF) and QQ plot available via API and UI |
| FR-DATA-07 | **Assumption registry:** every parameter not derived from data (disruption probabilities, severity ranges, copula loadings, tier prices, exposures) has an ID, value, rationale and source, and appears in the UI with an "Assumption" badge | P0 | No unlabeled hard-coded parameter in engine config; registry exportable as JSON |
| FR-DATA-08 | Ingestion is idempotent and versioned by `ingest_batch_id`; completed ingestion creates an **immutable snapshot**; a run can start only on a **calibrated** snapshot and records the snapshot it used | P0 | Re-running ingestion creates no duplicates; a run's snapshot ID is shown in results; submitting a run on an uncalibrated snapshot returns `SNAPSHOT_NOT_READY` |

### 6.3 Scenario configuration

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-SCN-01 | CRUD for scenarios; a scenario is a versioned JSON config plus references to business entities | P0 | Edit creates a new version; old runs still reference their original version |
| FR-SCN-02 | Scenario Builder controls: disruption probability and severity per supplier or region, systemic copula loadings, energy stress level, market factor volatility multipliers, iteration count, seed | P0 | Out-of-range values rejected client- and server-side with explanatory messages |
| FR-SCN-03 | **Mitigation toggles:** dual-source a part, add safety buffer days, expedite a leg (cost vs time saved), hedge FX exposure by percentage | P0 (dual-source, buffer), P1 (expedite, hedge) | Each toggle modifies the config and appears in the Compare view as a named delta |
| FR-SCN-04 | Scenario presets: "Baseline", "Port strike", "Heat wave + market sell-off", "Recovery" | P0 (2 presets), P1 (rest) | Presets load in one click and run without edits |
| FR-SCN-05 | Clone and compare scenarios | P0 | Clone preserves entity links; Compare accepts 2 to 3 runs |

### 6.4 Simulation orchestration (Node.js + RabbitMQ + C#)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-SIM-01 | `POST /runs` validates the scenario, creates a `runs` row (status `queued`), publishes a job to RabbitMQ, returns `runId` | P0 | Response < 300 ms; job visible in queue |
| FR-SIM-02 | C# worker consumes jobs with prefetch = 1, acknowledges only after results are persisted; failed jobs are retried up to the queue's delivery limit (3 attempts in total), then dead-lettered, and the run is marked `failed` with an error code from the closed set in Section 10.4 | P0 | Killing the worker mid-run leads to redelivery, not a stuck `running` status |
| FR-SIM-03 | Worker publishes progress events at ≤ 4 Hz: iterations done, percent, running partial statistics (mean loss, VaR95) | P0 | Progress bar and convergence mini-chart update live in the browser |
| FR-SIM-04 | Node relays progress to the owning user's WebSocket connection only | P0 | A second user never receives another user's events (automated test) |
| FR-SIM-05 | Run cancellation: `POST /runs/:id/cancel` records a cancel request in a `run_control` document; the worker polls it every 500 ms and trips a cancellation token | P0 | Running runs stop within 2 s; runs still queued are cancelled without computing; both end as `cancelled` |
| FR-SIM-06 | **Determinism:** identical (scenario version, seed, data snapshot, engine version) yields identical results regardless of core count | P0 | Test runs with 1 vs 8 threads and compares outputs exactly |
| FR-SIM-07 | Results persisted to MongoDB by the C# worker: summary document plus per-iteration sample chunks | P0 | Results retrievable after the worker restarts |
| FR-SIM-08 | Retention: keep the last 50 runs per user; sample chunks expire after 14 days (summaries kept) | P1 | TTL index present; documented in README |
| FR-SIM-09 | Adaptive iteration count: stop once VaR99 standard error < target | P2 | Run reports the N used and the achieved standard error |
| FR-SIM-10 | **Common random numbers:** runs sharing seed, snapshot and engine version use identical random draws for every entity present in both scenarios, even when a mitigation adds or removes other entities | P0 | Test: baseline vs mitigated run with the same seed gives exactly equal samples for unaffected orders |
| FR-SIM-11 | **Idempotent processing:** redelivered jobs and duplicate or out-of-order events never corrupt run state; a run counts as completed only when its summary document exists (written after all sample chunks) | P0 | Test: process the same job twice and replay events out of order; final state and results are identical |
| FR-SIM-12 | Wall-clock guard: runs exceeding 120 s (configurable) are cancelled and marked `failed` with `RUN_TIMEOUT`; queued runs idle for more than 10 min are failed with `QUEUE_TIMEOUT` | P0 | Test with an artificially slow run |

### 6.5 Supply Chain module

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-SC-01 | Model the product structure as a directed acyclic graph (BOM): part arrival time = sum of leg times along its route; product ready time = max over required parts + assembly time | P0 | Unit test on a hand-computable 3-part example matches expected critical path; BOM cycles are rejected when entities are saved |
| FR-SC-02 | Leg transit times sampled from calibrated lognormal (by mode/region); supplier production time from a triangular distribution (assumption) | P0 | Sample mean/variance within 1% of analytical values in a statistical test |
| FR-SC-03 | Disruption events per supplier/region: Bernoulli occurrence (probability modulated by systemic factor) with delay drawn from Triangular(min, mode, max) | P0 | Event frequency across iterations matches configured probability within tolerance |
| FR-SC-04 | Per-order outputs: P(on-time), expected delay, P50/P90/P95/P99 lead time, tail risk P(delay > X days) | P0 | Values shown in a sortable table and reproduced in the API |
| FR-SC-05 | **Decision output:** recommended order-release date to reach a user-chosen on-time probability (default 95%), computed as the corresponding lead-time quantile | P0 | Changing the target confidence updates the date instantly (client-side from stored quantiles) |
| FR-SC-06 | Revenue-at-risk per iteration: lost margin on late orders plus contractual penalties (see Section 7.5) | P0 | Feeds the aggregator; shown as its own contribution bar |
| FR-SC-07 | Safety stock sizing: quantile of demand-during-lead-time minus its mean, at a target service level | P1 | Output per critical part with the formula visible in the Methods screen |
| FR-SC-08 | Supply network visualization: nodes sized by exposure, edges colored by delay risk | P1 | Rendering with ≤ 100 nodes stays interactive |

### 6.6 Energy module

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-EN-01 | Compute net load = demand − (solar + wind) from historical hourly grid data for each plant's balancing authority | P1 | Net-load series and its stress percentiles visible in Data & Methods |
| FR-EN-02 | Tiered price rule (assumption registry entries): price multiplier as a step function of net-load percentile | P1 | Tiers editable in Scenario Builder |
| FR-EN-03 | Quarterly energy-cost multiplier distribution via empirical-quantile mapping (Section 7.4); linked to the systemic factor | P1 | Feeds aggregator; contribution bar appears |
| FR-EN-04 | 72-hour forecast: simulate temperature and cloud-cover uncertainty, output hourly P(net load > capacity) and a fan chart | P2 | Fan chart with P10/P50/P90 bands |
| FR-EN-05 | Automated alert rule: when P(exceedance) crosses a threshold, emit a suggested pricing tier or load-shift recommendation | P2 | Alert object generated and shown with its probability |

### 6.7 Financial / ERM aggregation

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-FIN-01 | Simulate K market factors (default K = 3) over a one-quarter horizon (63 trading days) using GBM with a Cholesky-correlated shock vector | P0 | Test: sample correlation of simulated shocks matches the input matrix within tolerance |
| FR-FIN-02 | Map factor moves to P&L: raw-material cost (copper), FX translation, treasury portfolio mark-to-market | P0 | Per-exposure contribution reported |
| FR-FIN-03 | **One-factor Gaussian copula linking modules** through the systemic stress factor M, anchored on the equity-index shock (Section 7.3) | P0 | Setting loading λ = 0 produces independent modules; λ > 0 raises the measured correlation between supply loss and market loss (test) |
| FR-FIN-04 | Aggregate per-iteration earnings impact; report mean, VaR95, VaR99, CVaR95, CVaR99, probability of breaching an earnings-miss threshold | P0 | Formulas match Section 7.5; unit test against a synthetic distribution with a known quantile |
| FR-FIN-05 | **Risk attribution:** contribution of each module to VaR and CVaR (component CVaR via conditional means in the tail) | P0 | Contributions sum to the total within numerical tolerance |
| FR-FIN-06 | Sensitivity tornado: one-at-a-time ±20% parameter perturbation using common random numbers | P1 | Top-10 drivers ranked by ΔVaR95 |
| FR-FIN-07 | Optional Student-t shocks for market factors | P2 | Selectable; changes tail quantiles measurably |

### 6.8 ML baseline (optional lightweight model)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-ML-01 | Quantile regression (P10/P50/P90) of historical lead time on order features (shipping mode, region, month, order size); implemented with ML.NET or exported from an offline notebook | P1 | Hold-out pinball loss reported; P90 coverage within 90% ± 3 points |
| FR-ML-02 | The Monte Carlo engine uses the model's conditional location/scale as leg parameters when the model is enabled | P1 | Toggle in Scenario Builder; Compare view shows the effect on VaR |
| FR-ML-03 | Model card: data used, features, metrics, known failure modes | P1 | Rendered in Data & Methods |

### 6.9 Dashboard and storytelling (React)

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-UI-01 | Screens as specified in Section 11 | P0 | Each screen reachable in ≤ 2 clicks from Overview |
| FR-UI-02 | Executive Overview: hero KPIs (VaR95, VaR99, CVaR95, P(earnings miss)), earnings-impact histogram with VaR lines, module contribution chart, auto-generated plain-language summary | P0 | Summary text is template-generated from the numbers and always agrees with them |
| FR-UI-03 | Live Run Monitor: progress bar, iterations/sec, convergence line of running VaR | P0 | Updates ≥ 2×/s during a run |
| FR-UI-04 | Compare view: overlaid histograms for 2 to 3 runs, ΔVaR and ΔCVaR table, named mitigation deltas | P0 | Switching runs doesn't refetch full sample arrays unnecessarily (uses summary + histogram bins) |
| FR-UI-05 | Data & Methods screen: sources and licenses, data-quality report, calibration plots, assumption registry, validation results, limitations | P0 | Every number on Overview links to its method and data source |
| FR-UI-06 | Limitations banner on every results screen: "Illustrative company; outputs are model estimates, not advice" | P0 | Always visible, not dismissible |
| FR-UI-07 | Accessible chart palette (colorblind-safe), keyboard-navigable controls, labels on all axes and units | P1 | Passes an automated axe scan with no critical issues |
| FR-UI-08 | Responsive down to tablet width | P1 | Verified at 768 px |
| FR-UI-09 | **Degraded modes:** when `/ready` reports `engineOnline: false`, show a banner, disable Run and keep template results viewable; when the WebSocket is down, show a banner and poll `GET /runs/:id` every 2 s for active runs; after any reconnect, resynchronize active runs | P0 | Stopping the engine container produces the banner within 30 s; killing the socket does not freeze progress display |

### 6.10 Reporting and export

| ID | Requirement | Pri | Acceptance criteria |
|---|---|---|---|
| FR-RPT-01 | Export run summary as JSON and CSV | P1 | Includes config snapshot, seed, snapshot ID, engine version |
| FR-RPT-02 | One-page PDF risk brief | P2 | Contains KPIs, histogram, top drivers, assumptions list |

---

## 7. Quantitative Methodology Specification

This section is the contract for the C# engine. Notation: i = iteration (1…N), α = confidence level.

### 7.1 Random draws and determinism

Every random draw is a **pure function of its address**, not of mutable generator state:

```
u = Uniform( Mix64( seed ⊕ Mix64( iteration ⊕ Mix64( streamId ⊕ Mix64( drawIndex ) ) ) ) )   // 53-bit mantissa, open interval (0,1)
z = Φ⁻¹(u)                                                                                     // Wichura AS241 inverse normal CDF
```

`Mix64` is the SplitMix64 finalizer. `streamId` is fixed per module (market, supply, energy). `drawIndex` comes from **stable entity IDs** (for example, leg 3 of part P-17), never from loop counters.

- **Thread-count independence:** iteration `i` yields the same numbers on any thread, so results are identical at any core count (FR-SIM-06).
- **Common random numbers (FR-SIM-10):** in two scenarios that share seed, snapshot and engine version, any entity present in both receives identical draws even if a mitigation adds or removes other entities. That is what makes ΔVaR in the Compare view and the sensitivity tornado meaningful.
- **Fixed draw budget per entity:** each leg and event consumes its draws whether or not they change the outcome, so toggling one feature never shifts unrelated draws.
- `Parallel.For` runs over blocks of iterations (default 1,000) purely for scheduling. Blocks write into preallocated `double[]` result arrays at their own indices; the hot loop has no shared mutable state.
- Reductions (quantiles, CVaR, histograms, contributions, batch means) run after the parallel phase, single-threaded, in iteration-index order.
- Generator uniformity, serial correlation, cross-stream independence and the accuracy of Φ⁻¹ are verified by unit tests (Section 7.9). Design detail: architecture.md §7.3.

### 7.2 Market factors (GBM with correlation)

For factor k over horizon T (in years; one quarter = 63/252):

```
S_k(T) = S_k(0) · exp[ (μ_k − σ_k²/2)·T + σ_k·√T·Z_k ]
Z = L·ε,   L·Lᵀ = Σ_corr (Cholesky),   ε ~ N(0, I)
```

- σ_k is annualized volatility from log returns (window documented, default 3 years of daily data). μ_k defaults to a conservative drift (documented assumption; set to zero for VaR runs unless overridden).
- Σ_corr is the sample correlation matrix of log returns. If it isn't positive definite, apply nearest-PD repair and log the event.

### 7.3 Linking modules: one-factor Gaussian copula

Define the **systemic stress factor** from the equity shock: `M = −Z_equity` (bad markets = high stress). For each module j (supply, energy) and each independent noise term η ~ N(0,1):

```
Z_j = λ_j · M + √(1 − λ_j²) · η_j        λ_j ∈ [0, 0.8], default 0.3
```

Consequences:
- λ_j = 0 gives independent modules. λ_j → 1 gives near-perfect co-movement.
- Leg transit time: `T_leg = exp(μ_leg + σ_leg · Z_leg)` where (μ, σ) come from calibration.
- Disruption occurs if `Z_event > Φ⁻¹(1 − p)`, so a high M raises the effective event probability without changing the marginal probability p (the marginal stays exactly p because Z_event is standard normal).
- λ values are **assumptions**, surfaced in the registry, varied in sensitivity analysis, and justified in the deck as a modeling choice, not a measured fact.

### 7.4 Energy cost multiplier (P1)

1. From historical hourly data per balancing authority, compute net load = demand − (solar + wind).
2. Apply the tier table to net-load percentiles to get hourly price multipliers (assumption layer).
3. Aggregate to a quarterly cost multiplier for each historical quarter.
4. Simulation draw: `u_E = Φ(Z_E)`, `m_E = F̂⁻¹(u_E)` where F̂ is the empirical distribution of historical quarterly multipliers (lognormal fit if fewer than 20 quarters).
5. Quarterly energy cost = baseline load cost × m_E.
6. Scenario override: `energyStress` is an optional, dimensionless multiplier in `[0, 10]` with `1` = calibrated baseline. When set, the sampled cost multiplier becomes `m_E · energyStress`; when absent, the engine uses `1`. It is an assumption (`energy_stress_multiplier`), surfaced in the registry and varied in sensitivity analysis.

The 72-hour operational forecast (P2) simulates hourly demand = f(temperature, hour, weekday) + bootstrapped residual, and solar yield as a function of clear-sky output and sampled cloud cover.

### 7.5 Earnings impact and risk measures

Per iteration i, with `late_o = 1[T_o > D_o]` for order o:

```
LostMargin_i  = Σ_o  late_o · Rev_o · lostSalesFrac_o
Penalty_i     = Σ_o  late_o · Rev_o · penaltyRate_o · min(delayDays_o, cap_o) / 30
EnergyExtra_i = BaselineEnergy · (m_E,i · s_E − 1)             // s_E = energyStress, default 1
MaterialΔ_i   = Σ_k  exposure_k · (S_k,i(T)/S_k(0) − 1)          (cost-side exposures)
FXΔ_i         = FXexposure · (FX_i(T)/FX(0) − 1) · (1 − hedgeRatio)
Treasury_i    = Σ_p  V_p · (S_p,i(T)/S_p(0) − 1)

EarningsImpact_i = − LostMargin_i − Penalty_i − EnergyExtra_i − MaterialΔ_i − FXΔ_i + Treasury_i
```

Risk measures on the loss L_i = −EarningsImpact_i:

```
VaR_α   = quantile_α(L)
CVaR_α  = mean( L_i | L_i ≥ VaR_α )
P(miss) = P( EarningsImpact < −threshold )
Component CVaR_j = mean( contribution_j,i | L_i ≥ VaR_α )     (sums to total CVaR)
```

Sign conventions and units (currency, per quarter) appear on every chart axis.

### 7.6 Calibration procedure

1. Group shipment history by (mode, region); require ≥ 200 observations per group, otherwise pool to a parent group.
2. Fit lognormal by maximum likelihood; fit Weibull and gamma as comparators.
3. Select by AIC; report KS statistic and QQ plot.
4. Chronological split: fit on the first 80% of time, evaluate on the last 20%.
5. Persist parameters with the data snapshot ID.

### 7.7 Convergence and uncertainty reporting

- Batch means: split N iterations into 20 batches, compute VaR in each, report the mean and standard error.
- Report 95% confidence intervals on VaR and CVaR.
- Running VaR95 trace shown live in the Run Monitor.

### 7.8 Model limitations (shown to users, not hidden in an appendix)

- GBM and lognormal tails are lighter than real crisis tails; real extremes are likely worse.
- Disruption probabilities and severities are expert assumptions, not estimates from this dataset.
- A single systemic factor captures common stress but not regional clusters.
- The company is fictional; absolute dollar figures illustrate the method.
- Historical stationarity is assumed; regime changes are not modeled.

### 7.9 Validation plan

| Check | Method | Pass criterion |
|---|---|---|
| Distribution fit | KS statistic + QQ plot + AIC comparison | Documented per group; lognormal selected or exception recorded |
| Lead-time predictive coverage | Fit on first 80%, test quantile coverage on last 20% | P90 coverage 90% ± 3 points |
| Market VaR backtest | Rolling window on held-out period; count exceptions; Kupiec POF test | p > 0.05 |
| Math correctness | Closed-form checks: E[S_T] = S_0·e^(μT); VaR of a normal sample vs analytic; Cholesky reproduces Σ | Tolerances in test suite |
| Copula behavior | λ = 0 gives ≈ 0 correlation between module losses; λ > 0 gives positive | Automated statistical test |
| Reproducibility | Same inputs, 1 vs N threads | Bit-identical outputs |
| Common random numbers | Baseline vs mitigated run, same seed, snapshot and engine version | Exactly equal samples for entities unaffected by the mitigation |
| Generator quality | KS uniformity, lag-1 serial correlation, correlation across `streamId`s and adjacent `drawIndex`es; Φ⁻¹ vs MathNet across the unit interval including tails | Within documented tolerances; must pass before model tests are trusted |
| Convergence | Batch-means SE | < 2% of VaR99 at default N |

---

## 8. System Architecture

### 8.1 Component view

```mermaid
flowchart LR
  subgraph Client
    UI[React + TypeScript<br/>Chart.js / D3]
  end
  subgraph Gateway[Node.js API Gateway]
    API[REST API + Auth]
    WS[WebSocket Hub]
    ING[Ingestion Pipeline]
  end
  subgraph Compute[.NET Core Engine]
    W[Simulation Worker<br/>Parallel.For blocks]
    CAL[Calibration Jobs]
  end
  MQ[(RabbitMQ)]
  PG[(PostgreSQL)]
  MG[(MongoDB)]

  UI -- HTTPS --> API
  UI <-- WSS --> WS
  API --> PG
  API -- publish job --> MQ
  MQ -- consume --> W
  MQ -- consume --> CAL
  W -- progress events --> MQ
  MQ -- events --> WS
  W -- results --> MG
  CAL -- params --> MG
  ING -- raw/clean data --> MG
  API -- read results --> MG
  W -- read params --> MG
```

### 8.2 Responsibilities

| Component | Owns | Must not |
|---|---|---|
| **React SPA** | Visualization, scenario editing, live progress display | Contain simulation or risk math |
| **Node.js gateway** | AuthN/Z, validation, scenario CRUD, job publishing, event consumption and WebSocket fan-out, ingestion (extract, validate, clean, structural transforms, load), snapshot creation | Run Monte Carlo loops or statistical fitting |
| **.NET engine** | All stochastic computation, statistical transforms and calibration fits (returns, volatility, correlation, distribution fits), deterministic draws, persisting results | Handle end-user auth or HTTP sessions |
| **PostgreSQL** | Users, entities (suppliers, parts, BOM, routes, facilities, orders), scenarios and versions, run metadata, audit log | Store simulation sample arrays |
| **MongoDB** | Raw and clean datasets, time series, calibration parameters, simulation summaries and samples, data-quality reports | Be the source of truth for users or scenarios |
| **RabbitMQ** | Job distribution, progress events, dead-letter handling | Carry large payloads (IDs only; data stays in the stores) |

### 8.3 Run lifecycle (sequence)

1. UI calls `POST /runs`. Gateway validates, writes `runs(status=queued)` to PostgreSQL, publishes `{runId, scenarioVersionId, seed, iterations, snapshotId}` to `erm.jobs`.
2. Worker consumes, reads the config snapshot from the job message and the calibration parameters from MongoDB, and emits `run.started`.
3. Engine executes blocks in parallel. Every 250 ms it publishes `run.progress` with counters and running statistics.
4. On completion, worker writes the sample chunks and then the summary document (the commit marker) to MongoDB, publishes `run.completed {mongoRunId}`, then acknowledges the job message.
5. Gateway applies the event with a conditional, forward-only update to `runs(status=completed)` and relays it to the user's socket. UI fetches `GET /runs/:id/results`.

Sequences for cancellation, worker crash and degraded mode, plus the full run state machine, are in architecture.md §10.

**Design decision:** the job message carries a *full config snapshot* (small JSON), so the engine never connects to PostgreSQL. One fewer credential, one fewer failure mode, and runs stay reproducible even if entities are edited later.

### 8.4 RabbitMQ topology

Authoritative definition: architecture.md §9.1. Summary:

| Object | Type | Purpose |
|---|---|---|
| `erm.jobs` | direct exchange | Job submission; routing keys `simulate`, `calibrate` |
| `erm.sim.jobs`, `erm.calib.jobs` | quorum queues, `x-delivery-limit=3`, dead-letter to `erm.dlx` | Jobs; prefetch = 1 per worker |
| `erm.dlx` / `erm.dead` | exchange / queue | Jobs that exhausted their attempts; the gateway marks the matching run `failed` |
| `erm.events` | topic exchange | Worker events; keys `run.<id>.started`, `.progress`, `.completed`, `.failed`, `.cancelled`, and `calibration.<snapshotId>.completed` / `.failed` |
| `erm.events.state` | durable queue | State transitions; competing gateway consumers; at-least-once delivery, applied with conditional forward-only updates |
| `erm.events.progress.<instanceId>` | exclusive, auto-delete, drop-head | Live progress feed per gateway instance; lossy by design |

Messages are persistent (progress excepted), consumers use manual acknowledgement, publishers use confirms. Cancellation doesn't use the broker: the gateway writes a `run_control` document that the worker polls every 500 ms.

### 8.5 Technology choices

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite; Chart.js (canvas) for histograms/fans; D3 for network graph; TanStack Query; Tailwind | Canvas charts stay smooth with 10k-point data |
| Gateway | Node.js 20+ LTS, Fastify or Express, `ws`, `amqplib`, `zod` for validation, `pg`, official `mongodb` driver | Zod schemas shared with frontend types |
| Engine | .NET 8+ (LTS), `MathNet.Numerics`, `MongoDB.Driver`, `RabbitMQ.Client`, optional ML.NET | xUnit + BenchmarkDotNet |
| Stores | PostgreSQL 15+, MongoDB 6+ (time series collections) | Managed free tiers for deployment |
| Edge | Caddy 2 reverse proxy: automatic HTTPS, serves the built SPA, proxies `/api` and `/ws` (single origin) | No CORS or WebSocket-proxy surprises |
| Packaging | Docker + docker-compose for local and demo environments | One command to run everything |
| CI | GitHub Actions: lint, unit tests (all three stacks), build images | Required green before deploy |

### 8.6 Engine performance design notes

- No LINQ, boxing or per-iteration allocations in the inner loop; preallocated `double[]` result arrays.
- Random draws are stateless functions of `(seed, iteration, streamId, drawIndex)`; no generator objects live in the loop (Section 7.1).
- One heavy compute job at a time per worker process (calibration and simulation share a gate); scale by adding worker containers.
- Progress via `Interlocked.Add` on a shared counter; a timer thread publishes at ≤ 4 Hz (never from worker threads).
- `CancellationToken` checked once per block.
- `ParallelOptions.MaxDegreeOfParallelism` defaults to `Environment.ProcessorCount − 1` (leave one core for I/O).
- Benchmarks kept in the repo and cited in the deck.

---

## 9. Data Architecture

### 9.1 Candidate data sources

Confirm license, terms of use, and available series **before** committing. Record the outcome in `docs/data-sources.md` and on the Data & Methods screen.

| Domain | Candidate source | Used for | Check before use |
|---|---|---|---|
| Supply chain | DataCo Smart Supply Chain dataset (Kaggle/Mendeley): scheduled vs real shipping days, shipping mode, region | Lead-time distributions (calibration, ML baseline) | License text; field definitions; whether delays look realistic |
| Market | FRED (copper price, EUR/USD, index series) and/or a price-history API or CSV source | GBM drift/vol/correlation | Terms of use on redistribution; data frequency (daily vs monthly) |
| Weather (P1) | Open-Meteo historical API or NOAA | Temperature, cloud cover for demand/solar | Attribution and non-commercial terms |
| Grid (P1) | U.S. EIA open data (hourly demand and generation by source for balancing authorities such as ERCOT and CAISO) | Net load and stress percentiles | API key; series availability for solar and wind per authority |
| Disruption events | Expert assumptions, plus any public event-frequency statistics found | Disruption probability/severity | Flag as **Assumption** in registry; never present as data-derived |

If a source can't be licensed or accessed, document the substitute and the reason. Don't fall back to randomly generated "dummy" market or weather data; judges notice, and the Data & Analytical Rigor criterion (15%) depends on it.

### 9.2 PostgreSQL (relational, strictly structured)

| Table | Key columns |
|---|---|
| `users` | id, email (unique), password_hash, role (`admin`, `analyst`, `viewer`, `demo`), expires_at (demo users only), created_at |
| `companies` | id, name, is_synthetic (bool), base_currency, quarterly_revenue_baseline |
| `facilities` | id, company_id, name, balancing_authority, baseline_load_mwh, baseline_energy_cost |
| `suppliers` | id, name, country, region, base_reliability, notes |
| `parts` | id, name, criticality, unit_cost |
| `bom_items` | parent_part_id, child_part_id, quantity (composite PK; acyclic check on insert) |
| `supplier_parts` | supplier_id, part_id, share (0–1), production_days_min/mode/max |
| `routes` | id, supplier_id, facility_id, mode, legs (ordered), calibration_group |
| `orders` | id, product_part_id, quantity, revenue, order_date, deadline_date, penalty_rate, lost_sales_frac |
| `market_exposures` | id, company_id, factor_symbol, exposure_type (cost / fx / treasury), amount, hedge_ratio |
| `scenarios` | id, owner_id, name, created_at |
| `scenario_versions` | id, scenario_id, version, config_json, created_at |
| `assumptions` | id, key, value, unit, rationale, source, updated_at |
| `runs` | id (ULID), scenario_version_id, owner_id, is_template, status (`queued`, `running`, `cancelling`, `completed`, `failed`, `cancelled`), seed, iterations, snapshot_id, engine_contract, engine_version, mongo_run_id, error_code, error_detail, queued_at, started_at, finished_at, heartbeat_at |
| `audit_log` | id, user_id, action, entity, entity_id, at |

Constraints: foreign keys everywhere; `ON DELETE RESTRICT` on referenced entities used by runs; indexes on `runs(scenario_version_id, status)` and `orders(deadline_date)`.

### 9.3 MongoDB (document, high-write, time series)

| Collection | Shape / notes |
|---|---|
| `raw_ingest` | Source payload + `ingest_batch_id`, retrieval time, checksum |
| `shipments_clean` | One document per shipment: order_date, mode, region, scheduled_days, actual_days, flags |
| `market_prices` | **Time series collection** (timeField `date`, metaField `symbol`); daily closes |
| `market_stats` | Per-snapshot: volatility, drift, correlation matrix, PD-repair flag |
| `weather_hourly` (P1) | Time series collection (meta: location) |
| `grid_hourly` (P1) | Time series collection (meta: balancing authority); demand, solar, wind, net load |
| `calibration_params` | Per-group fits: distribution, params, AIC, KS, n, snapshot_id |
| `dq_reports` | Per ingest batch: stage counts, rejects by reason, before/after stats |
| `ingest_batches` | Per ingestion run: source, status, retrieval time, payload checksum, license note |
| `snapshots` | Immutable pointer to a coherent data state: batch IDs, checksums, licenses, `calibrated` flag, calibration version |
| `run_control` | Cancel requests `{runId, cancelRequested, requestedAt}`; polled by the worker; TTL 24 h |
| `simulation_runs` | Config snapshot, seed, engine version, summary stats, per-order stats, histogram bins, convergence trace. Written **last**: its presence marks the run committed |
| `simulation_samples` | **Chunked** arrays: `{runId, metric, chunkIndex, values[]}`, ~5,000 values per chunk |
| `run_progress` | Optional debug trail with TTL index (24 h) |

Why chunked samples: it keeps each document far below the 16 MB limit, lets the UI page through data, and allows histograms to be rebuilt without loading everything. Typical run: 10,000 iterations × ~8 metrics × 8 bytes ≈ 0.6 MB.

Indexes: `simulation_runs(runId)`, `simulation_samples(runId, metric, chunkIndex)`, `shipments_clean(mode, region, order_date)`; TTL on `simulation_samples.createdAt` (14 days) and `run_progress`.

### 9.4 Data governance

- No personal data is collected or stored beyond user email and password hash.
- Every dataset records license, source URL and retrieval date; attribution appears in the UI and README.
- Raw files stay out of the Git repo if their license forbids redistribution; provide loader scripts instead.
- Secrets live in environment variables; `.env.example` committed, `.env` ignored.

---

## 10. API Specification

Base path `/api/v1`. All endpoints except `/auth/*` and `/health` require `Authorization: Bearer <JWT>`. Errors use `{ "error": { "code", "message", "details?" } }`.

### 10.1 REST

| Method | Path | Purpose | Pri |
|---|---|---|---|
| POST | `/auth/register`, `/auth/login` | Account creation, login | P0 |
| POST | `/auth/judge-demo` | Create an ephemeral demo user (24 h), clone template scenarios, return a token | P0 |
| GET | `/auth/me` | Current user | P0 |
| POST | `/ws-ticket` | Issue a single-use WebSocket ticket (30 s TTL) | P0 |
| GET/POST/PUT/DELETE | `/entities/{suppliers\|parts\|orders\|facilities\|exposures}` | Business entity CRUD | P0 |
| GET/POST | `/scenarios` | List / create | P0 |
| GET/PUT | `/scenarios/:id` | Read / create new version | P0 |
| POST | `/scenarios/:id/clone` | Clone | P0 |
| POST | `/runs` | Start run `{scenarioVersionId, iterations, seed?}` | P0 |
| GET | `/runs`, `/runs/:id` | List / status | P0 |
| POST | `/runs/:id/cancel` | Cancel | P0 |
| GET | `/runs/:id/results` | Summary, histogram bins, per-order stats, contributions | P0 |
| GET | `/runs/:id/samples?metric=&chunk=` | Paged raw samples | P1 |
| GET | `/runs/compare?ids=a,b,c` | Side-by-side summaries and deltas | P0 |
| GET | `/data/sources`, `/data/quality`, `/data/calibration` | Methods screen content | P0 |
| POST | `/data/ingest` | Trigger ingestion (admin only) | P0 |
| GET | `/assumptions` | Assumption registry | P0 |
| GET | `/runs/:id/export?format=json\|csv` | Export | P1 |
| GET | `/health`, `/ready` | Liveness / readiness (`/ready` includes `engineOnline`) | P0 |

### 10.2 WebSocket

Obtain a ticket with `POST /ws-ticket` (single use, 30 s TTL), then connect to `/ws?ticket=<ticket>`. Tokens are never placed in URLs, where proxies and access logs would capture them. Server-to-client events:

```json
{ "type": "run.progress", "runId": "r_123", "seq": 87, "pct": 42.5, "iterationsDone": 4250,
  "itersPerSec": 18400, "partial": { "meanLoss": 1.82e6, "var95": 6.10e6 } }
```

Other types: `run.queued`, `run.started`, `run.completed {mongoRunId}`, `run.failed {errorCode}`, `run.cancelled`. Events are delivered only to the run's owner. Progress is lossy by design: clients ignore events with a stale `seq` and resynchronize with `GET /runs/:id` after every reconnect.

### 10.3 Queue message: simulate job

```json
{
  "runId": "r_123",
  "engineContract": "1.0",
  "seed": 20261029,
  "iterations": 10000,
  "snapshotId": "snap_2026_11_02",
  "config": {
    "horizonDays": 63,
    "confidence": [0.95, 0.99],
    "copula": { "supply": 0.30, "energy": 0.30 },
    "marketFactors": [ { "symbol": "COPPER" }, { "symbol": "EURUSD" }, { "symbol": "SPX_ETF" } ],
    "orders": [ { "id": "o_1", "revenue": 480000, "deadlineDays": 45,
                  "penaltyRate": 0.02, "lostSalesFrac": 0.15 } ],
    "mitigations": [ { "type": "dual_source", "partId": "p_17" } ]
  }
}
```

The `engineContract` field versions the schema; the worker rejects unknown major versions. Message headers carry `message-id` (= `runId`) and `x-trace-id`; conventions in architecture.md §9.2.

### 10.4 Error codes (closed set)

`INVALID_CONFIG`, `CONTRACT_MISMATCH`, `NUMERIC_FAILURE`, `RUN_TIMEOUT`, `PERSIST_FAILED`, `DELIVERY_LIMIT_EXCEEDED`, `HEARTBEAT_TIMEOUT`, `QUEUE_TIMEOUT`, `PUBLISH_FAILED`, `SNAPSHOT_NOT_READY`, `INTERNAL`. The list lives in one shared contracts file used by gateway, engine and web.

---

## 11. UX Requirements

### 11.1 Screens

| # | Screen | Content | Pri |
|---|---|---|---|
| 1 | **Landing / Judge demo** | One-sentence promise, "Open live demo" button, link to methods | P0 |
| 2 | **Executive Overview** | KPI tiles (VaR95, VaR99, CVaR95, P(earnings miss)); earnings-impact histogram with VaR lines; module contribution chart; template-generated summary sentence, e.g. "There's a 5% chance this quarter's earnings fall more than $X short; Y% of that tail risk comes from supply delays." | P0 |
| 3 | **Scenario Builder** | Grouped controls (supply, energy, market, linkage, mitigations); assumption badges; "Run" with iteration/seed fields | P0 |
| 4 | **Run Monitor** | Progress bar, iterations/sec, live running-VaR convergence line, cancel button | P0 |
| 5 | **Supply Chain** | Per-order table (P on-time, P95 lead time, recommended release date with confidence slider); lead-time distribution chart; network graph (P1) | P0 |
| 6 | **Compare** | Overlaid histograms, ΔVaR/ΔCVaR table, mitigation labels | P0 |
| 7 | **Data & Methods** | Sources and licenses, pipeline diagram with row counts, data-quality report, fit plots, assumption registry, validation results, limitations | P0 |
| 8 | **Energy** | Quarterly cost-multiplier distribution; net-load percentiles; (P2) 72-hour fan chart and alerts | P1 |
| 9 | **Market** | Factor fan charts, correlation heatmap | P1 |

### 11.2 Design principles

- **Answer first.** The Overview shows the executive question and the number before any controls.
- **Show uncertainty honestly.** Never display a single point estimate without its interval or distribution.
- **Every number is traceable.** Hover or click reveals formula, data source and assumptions.
- **Assumptions look like assumptions.** Distinct badge and color; no assumption presented as data.
- **Fast feedback.** 10,000-iteration runs finish in seconds, so the interface invites experimentation.

### 11.3 Demo storyline (reused in the video and live walkthrough)

1. Open the live link, enter via the judge demo. Overview shows baseline risk.
2. Ask the question: "What if a Southeast Asia port closes and equities sell off the same month?" Load the preset, run it, watch live progress.
3. Overview shifts; the contribution chart shows supply delays dominating the tail.
4. Supply Chain screen: three orders drop below 80% on-time; the recommended release date moves earlier.
5. Apply "dual-source part P-17" and "add 7 buffer days". Run again.
6. Compare: ΔVaR99 quantified; the mitigation's benefit stated in currency.
7. Data & Methods: real data sources, cleaning counts, fit plot, backtest result, limitations. Close on rigor.

---

## 12. Non-Functional Requirements

| ID | Category | Requirement | Pri |
|---|---|---|---|
| NFR-PERF-01 | Performance | Engine and end-to-end targets in Section 4.3 | P0 |
| NFR-PERF-02 | Performance | API read endpoints p95 < 300 ms (results from summary documents, not raw samples) | P0 |
| NFR-PERF-03 | Performance | Chart interactions ≥ 30 fps with 10,000-point datasets (use binned histograms and canvas rendering) | P1 |
| NFR-SCAL-01 | Scalability | Worker is stateless; N workers consume the same queue; documented in README | P0 |
| NFR-SCAL-02 | Scalability | 5 concurrent runs complete without failures on the demo environment | P0 |
| NFR-REL-01 | Reliability | Run states are never stuck: heartbeat timeout marks orphaned `running` runs as `failed` after 60 s without progress, and runs `queued` for more than 10 min as `failed`; a late `completed` from a slow-but-alive worker still wins | P0 |
| NFR-REL-02 | Reliability | Demo fallback: if no worker is consuming (`/ready` reports `engineOnline: false`), template runs still render, a notice is shown and Run is disabled (FR-UI-09) | P0 |
| NFR-SEC-01 | Security | HTTPS everywhere; JWT with expiry ≤ 1 h; single-origin deployment (no CORS needed); if hosting is split, CORS allows exactly the frontend origin | P0 |
| NFR-SEC-02 | Security | All input validated server-side (schemas); parameterized SQL only; payload size limits | P0 |
| NFR-SEC-03 | Security | No secrets in the repo; dependency audit (`npm audit`, `dotnet list package --vulnerable`) clean of high-severity issues at release | P0 |
| NFR-SEC-04 | Security | WebSocket connections authenticated by single-use ticket; events scoped to owner; tested | P0 |
| NFR-SEC-05 | Security | Least-privilege credentials per service for PostgreSQL, MongoDB and RabbitMQ (architecture.md §13.3); the engine has no PostgreSQL access | P1 |
| NFR-PRIV-01 | Privacy / Responsible use | Collect only email + password hash; no analytics trackers; privacy note in README | P0 |
| NFR-RAI-01 | Responsible AI | Limitations banner, assumption registry, model card (if ML enabled), explicit "not financial advice" notice | P0 |
| NFR-OBS-01 | Observability | Structured JSON logs with `runId` and `traceId` correlation across Node and .NET (`traceId` travels in the AMQP `x-trace-id` header); `/health` and `/ready` endpoints | P0 |
| NFR-OBS-02 | Observability | Basic metrics (queue depth, run duration, failures) logged or exposed | P1 |
| NFR-A11Y-01 | Accessibility | Colorblind-safe palette; text alternatives for charts (data table toggle) | P1 |
| NFR-MAINT-01 | Maintainability | Monorepo with `/web`, `/gateway`, `/engine`, `/infra`, `/docs`; README with 10-minute quickstart | P0 |
| NFR-MAINT-02 | Maintainability | Engine math in a pure library project (no I/O) so it's unit-testable and benchmarkable | P0 |

---

## 13. Testing and Validation Plan

| Level | Scope | Tooling | Pri |
|---|---|---|---|
| Unit: math | Distribution sampling vs analytic moments; Cholesky; GBM expectations; VaR/CVaR on known distributions; critical-path on hand-built BOM; copula behavior at λ = 0 and λ > 0 | xUnit | P0 |
| Unit: gateway | Validation schemas, auth, rate limits, WebSocket scoping | Vitest/Jest | P0 |
| Integration | Gateway → RabbitMQ → worker → MongoDB → gateway, using docker-compose services; DLQ and cancellation paths | Testcontainers or compose + scripts | P0 |
| Determinism | Same seed under 1 vs N threads, bit-identical summary | xUnit | P0 |
| Data pipeline | Fixture files with deliberate defects (duplicates, nulls, negative prices) produce expected reject counts | Vitest/Jest | P0 |
| Statistical validation | Fit coverage, KS, backtest, convergence (Section 7.9) | Notebook or CLI, output stored in `/docs/validation` | P0 |
| E2E | Judge demo → run → results → compare | Playwright | P0 |
| Load | 5 concurrent runs at 100,000 iterations | k6 or scripted clients | P1 |
| Accessibility | Automated axe scan on main screens | axe-core | P1 |
| Dry run | Someone outside the team follows the demo link cold and narrates what they understand | Manual | P0 |

Definition of done for any P0 requirement: implemented, covered by an automated test where meaningful, visible on the deployed environment, documented in the README or Methods screen.

---

## 14. Deployment and DevOps

### 14.1 Environments

| Environment | Purpose |
|---|---|
| Local | `docker compose up` brings up web, gateway, engine, RabbitMQ, PostgreSQL, MongoDB with seed data |
| Demo (public) | What judges see; must stay up through at least Nov 30 |

### 14.2 Hosting guidance (verify free-tier limits before committing)

- **Primary: single origin.** One VM runs Docker Compose with Caddy (automatic HTTPS, serves the built SPA, proxies `/api` and `/ws`), gateway, engine, RabbitMQ and, optionally, the databases. No CORS, no WebSocket-proxy surprises. Details: architecture.md §16.
- Alternative: static host for the SPA (Vercel, Netlify, Cloudflare Pages) with the API on the VM. Then CORS must allow exactly that origin and the WebSocket host must be configured.
- The VM must support long-lived WebSockets and **not sleep on idle**. Free tiers that spin down make the first judge wait 30+ seconds; avoid them or add an uptime pinger.
- PostgreSQL and MongoDB: managed free tiers (check storage caps, for example MongoDB's free tier is small, which is why sample retention is limited in FR-SIM-08).
- Memory check: .NET + Node + RabbitMQ on a 1 GB machine is tight. Budget at least 2 GB or reduce to one worker process.
- Pre-seed the demo: ingestion complete, calibration complete, 3 to 4 **template runs** (shared, read-only) that every demo user can open; regenerate them as the last step before the Nov 8 freeze.

### 14.3 Release hygiene

- Tagged release `v1.0-submission` on the commit that matches the deck and video.
- Freeze Nov 8, 6 pm; only bug fixes after that.
- README includes: problem, architecture diagram, quickstart, data sources and licenses, validation summary, limitations, team contributions.

---

## 15. Timeline and Team

### 15.1 Day-by-day plan (Oct 29 to Nov 10)

| Date | Milestone | Exit criterion |
|---|---|---|
| Thu Oct 29 | Scope lock; registrations (Devpost + Unstop); email organizers; repo + docker-compose skeleton; dataset downloads begin; schemas drafted | Repo runs "hello world" across all 5 services |
| Fri Oct 30 | Read released problem statements and fill Section 3.4; ingestion v1 (shipments + market); Postgres migrations; engine math library skeleton + first tests | Problem statement chosen; clean data in MongoDB |
| Sat Oct 31 | Calibration job (lognormal fit, KS, AIC); Cholesky + GBM; React shell + auth | First calibrated parameters stored |
| Sun Nov 1 | Supply chain sim (BOM DAG, legs, disruptions); copula linkage | Hand-computable test passes |
| Mon Nov 2 | Aggregator (EaR, VaR, CVaR, attribution); results persistence | End-to-end run from a script produces summary in MongoDB |
| Tue Nov 3 | Gateway: scenarios, runs, RabbitMQ publish; worker consume + progress events | Run triggered from API with progress events |
| Wed Nov 4 | WebSocket relay; Overview + Run Monitor screens. **Fallback decision on RabbitMQ.** | Live progress visible in browser |
| Thu Nov 5 | Scenario Builder; Supply Chain screen; mitigation toggles; determinism test; deploy v0 | Public URL working |
| Fri Nov 6 | Compare screen; Data & Methods screen; validation report; **cut-line review** (P1 stays or goes) | P0 feature complete on deployed environment |
| Sat Nov 7 | P1 work that survived the cut line (Energy first); polish; judge-demo seed data | Judge demo works cold |
| Sun Nov 8 | **Freeze 6 pm.** Bug fixes; load test; dry run with an outsider; start deck | Release tag created |
| Mon Nov 9 | Deck final; video recorded; README final; **submit on Devpost** | Submission confirmation received |
| Tue Nov 10 | Buffer (deadline 5:00 pm EST / 22:00 UTC). Verify links work from a fresh browser | Nothing new ships |

Architecture readiness gates G1 to G4 (architecture.md §20.1) map to Nov 2, Nov 4, Nov 6 and the Nov 8 freeze in this table.

If organizers confirm the Nov 25 deadline, P1/P2 work continues after Nov 10 on a feature branch and ships only if edits are allowed.

### 15.2 Roles (assign names today)

| Role | Owns |
|---|---|
| Engine & quantitative lead | Section 7, C# library, calibration, validation report |
| Gateway & data engineer | Node API, RabbitMQ, WebSocket, ingestion pipeline, PostgreSQL |
| Frontend lead | React app, charts, UX, accessibility |
| Product / presentation lead | Problem statement mapping, deck, video, README, dry runs |

On a team of fewer than four, double up roles and push P1 items down first.

---

## 16. Submission Pack

### 16.1 Checklist (Devpost requires 1 to 3; all three are planned)

- [ ] **PPT** (PDF copy also uploaded)
- [ ] **Working demo link** opened and verified from a fresh browser and a phone hotspot
- [ ] **Video** (optional but planned), ≤ 3 minutes
- [ ] Project title, overview, problem statement, methodology, impact and validation text
- [ ] Team contributions listed per member
- [ ] Repository link (public) with README
- [ ] Data licenses and attributions stated
- [ ] Track and problem statement named explicitly

### 16.2 Deck outline (12 slides)

| # | Slide | Time weight |
|---|---|---|
| 1 | Title, team, track, problem statement ID | — |
| 2 | The executive question: three risks, three silos | Problem Relevance |
| 3 | Why averages fail: tail example | Problem Relevance |
| 4 | Solution overview and demo screenshot | — |
| 5 | Data: sources, pipeline, quality counts | Data Rigor |
| 6 | Methods: distributions, GBM, copula (one diagram) | Data Rigor, Innovation |
| 7 | Architecture diagram and why each store/service exists | Technical |
| 8 | Engine performance: benchmark numbers (measured) | Technical |
| 9 | Validation: coverage, backtest, convergence, reproducibility | Data Rigor |
| 10 | Decisions: release date and mitigation delta-VaR with currency numbers | Impact |
| 11 | Limitations and responsible use; roadmap (P1/P2 items not shipped) | Impact, Feasibility |
| 12 | Live demo link, QR code, team contributions | Presentation |

### 16.3 Video script skeleton (≈ 3 minutes)

0:00 Question and stakes (20 s) → 0:20 live demo of storyline steps 2 to 6 (100 s) → 2:00 architecture and rigor in one pass (40 s) → 2:40 limitations and call to try the link (20 s). Record at 1080p; captions on.

---

## 17. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| 13-day schedule too tight for full stack | High | High | Tiered scope; cut line Nov 6; vertical slice first (data → engine → one chart by Nov 2) |
| Eligibility conflict (students only, team required) | Medium | Critical | Confirm with organizers and check every member today |
| Deadline ambiguity (Nov 10 vs Nov 25) | High | High | Plan to Nov 10; get written clarification |
| Released problem statements don't fit | Medium | High | Section 3.4 mapping; Open Innovation fallback; adjust framing, not architecture |
| Data licensing or access blocks a source | Medium | Medium | Verify on day 1; substitute source documented; never fake data |
| Free-tier hosting sleeps, caps memory, or blocks WebSockets | Medium | High | Always-on host; uptime pinger; precomputed-results fallback (NFR-REL-02) |
| RabbitMQ integration eats days | Medium | Medium | Fallback to HTTP + SSE at Nov 4 behind the same interface |
| Parallel nondeterminism undermines reproducibility claim | Low | High | Counter-based draws (Section 7.1) and ordered reductions; automated determinism and common-random-numbers tests |
| Disruption parameters criticized as invented | Medium | Medium | Assumption registry, sensitivity tornado, say so openly in the deck |
| Over-polishing the engine, under-investing in the story | Medium | Medium | Protected presentation block on Nov 8 to 9; outsider dry run |
| Live demo fails during judging | Low | High | Pre-seeded runs; video as backup; verify uptime daily |

---

## 18. Open Questions

1. Are all team members eligible under "students only"? Is the team size limited?
2. Which deadline governs: Devpost (Nov 10) or the organizer timeline (Nov 25)?
3. Which released problem statement are we answering, and does it restrict technologies or require provided datasets?
4. Is registration on Unstop mandatory in addition to Devpost? Is the ₹100 fee per team member?
5. May we update the submission after Nov 10?
6. Does the shortlisting round (Round 2) require a live presentation, and in what format?
7. Final scoring weights: Devpost lists them; the organizer site says "to be confirmed". Which apply?

---

## 19. Appendix

### 19.1 Glossary

| Term | Meaning |
|---|---|
| ERM | Enterprise Risk Management |
| Monte Carlo simulation | Estimating a distribution of outcomes by repeated random sampling |
| GBM | Geometric Brownian Motion, a standard model for asset price paths |
| VaR_α | Loss threshold exceeded with probability 1 − α over the horizon |
| CVaR_α | Average loss in the worst (1 − α) tail |
| Earnings-at-Risk | VaR applied to quarterly earnings impact |
| Cholesky decomposition | Factorization used to turn independent normals into correlated normals |
| Gaussian copula | Dependence structure built from correlated normals, linking separate marginal distributions |
| Kupiec POF | Statistical test of whether VaR exceedance frequency matches the stated confidence |
| KS test | Kolmogorov–Smirnov test of distribution fit |
| Net load | Demand minus renewable generation |
| Common random numbers | Reusing the same random draws across runs so differences reflect only parameter changes |

### 19.2 Requirement-to-criterion traceability (summary)

| Criterion | Primary requirement groups |
|---|---|
| Technical Implementation (25%) | FR-SIM, FR-SC, FR-FIN, NFR-PERF, NFR-SCAL, NFR-REL |
| Innovation & Originality (20%) | FR-FIN-03, FR-SCN-03, FR-DATA-07, FR-SC-05 |
| Problem Relevance (15%) | Section 3, FR-UI-02, Section 3.4 mapping |
| Data & Analytical Rigor (15%) | FR-DATA, Section 7, Section 13 |
| Impact & Feasibility (15%) | FR-SCN-03, FR-UI-04, FR-UI-06, Section 7.8, Section 14 |
| Presentation & Documentation (10%) | FR-AUTH-02, FR-UI-05, Section 16, NFR-MAINT-01 |

### 19.3 Sources

- DATANOVA 2026 Global Data-thon, Devpost challenge page (https://datanova-2026-global-data-thon.devpost.com/), retrieved Oct 29, 2026.
- DataNova Global Data-thon official site (https://datanovathon.com/), retrieved Oct 29, 2026.
- Project idea document supplied by the team (DataNova_ideas.pdf) and alignment notes (Ideas_alignment.png).
- `architecture.md` v1.0, the companion technical architecture. Where the two documents differed, this PRD (v1.1) was aligned to it.

### 19.4 Change log

| Version | Date | Changes |
|---|---|---|
| 1.0 | Oct 29, 2026 | Initial PRD |
| 1.1 | Oct 29, 2026 | Aligned with architecture.md v1.0. **Refinements:** counter-based random draws replace block-seeded generators (Section 7.1, FR-SIM-10); WebSocket single-use ticket replaces token in URL (Section 10.2); ephemeral per-visit demo users replace the shared judge account (FR-AUTH-02, FR-AUTH-05); quorum queues with delivery limit, separate state and progress queues, cancellation through `run_control` (Section 8.4, FR-SIM-02, FR-SIM-05); data model additions: `runs` columns, `snapshots`, `ingest_batches`, `run_control` (Sections 9.2, 9.3); statistical transforms move into the calibration job (FR-DATA-05); single-origin Caddy deployment (Sections 8.5, 14.2, NFR-SEC-01). **New requirements:** FR-SIM-11, FR-SIM-12, FR-UI-09, NFR-SEC-05. **Other:** snapshot must be calibrated before a run (FR-DATA-08), closed error-code set (Section 10.4), added validation rows for common random numbers and generator quality (Section 7.9). |

*End of document.*
