# Sites server performance — 24 October 2026

From `sites-server`, reproduce the campaign with:

```sh
node perf/simulate.mjs \
  --base https://atelier-roulette-test.zhonecloud.chatgpt.site \
  --origin https://zhonecloud-sketch.github.io --runs 5 \
  --levels 60,90,120 --rounds 3 \
  --client-source ../client/multiplayer.js --deployment 16 \
  --key-stdin
```

Enable the temporary owner controls as described in `perf/README.md`. Keys
are supplied through hidden stdin; report files contain no credentials. [1]

Expected output: a PASS/FAIL result for each tested player count, five run
records, a summary JSON file and explicit account-cleanup outcomes. [1]

## Measured result

The highest count passing every criterion in all five repetitions was
**60 concurrent simulated players**.

Escalation stopped at the first failing level in each repetition. The limit
lies between the observed passing and failing levels for this workload; it
is not an exact hardware maximum. See the per-level results below. [2]

These are short capacity sweeps, with 3 full live round(s) per level.
They establish the observed result for this location, source and time window.
A longer soak and additional network locations are needed before setting a
production capacity guarantee. No PostgreSQL performance is claimed. [1, 2]

The final campaign verified 2250 unique settlement records and
6750 accepted wager actions across its tested levels. Full
integrity findings and failed-request counts are preserved in the raw data.
These are cumulative campaign counts, not simultaneous player counts. [2]

The result is an operating bound for this traffic pattern. A failing level
can still settle every wager correctly while missing the responsiveness
targets. It must not be described as a server crash or a zero-player limit.
The final per-level tables show which criteria failed. [1, 2]

| Run | Best pass | First fail | Reason | Cleanup |
| --- | ---: | ---: | --- | --- |
| 1 | 60 | 90 | bet95 | verified |
| 2 | 60 | 90 | bet95 | verified |
| 3 | 60 | 90 | bet95, cadence | verified |
| 4 | 60 | 90 | bet95, cadence | verified |
| 5 | 60 | 90 | bet95, cadence | verified |

Cleanup verified means labelled accounts were removed and the prior room
allowance restored. No accepted wager was deleted before settlement. [1, 2]

Reason codes identify failed criteria below. `stale` means an update gap
over 6.5 seconds; `cadence` means fewer than 80% of expected polls completed.
`bet95` and `poll95` mean their p95 latency targets were exceeded. [1, 2]

| Run | Start (Kuala Lumpur) | Finish (Kuala Lumpur) |
| --- | --- | --- |
| 1 | 19:45:43 | 19:50:40 |
| 2 | 19:50:40 | 19:55:41 |
| 3 | 19:55:41 | 20:00:45 |
| 4 | 20:00:45 | 20:05:45 |
| 5 | 20:05:45 | 20:10:45 |

All performance figures below are milliseconds; p95 is the duration within
which 95% of completed successful requests finished. Failed and cancelled
requests are counted separately. Every level is checked against the same
published criteria, including wallet integrity and request completion. [1, 2]

| Run | Players | Result | Poll95 | Poll99 | Bet95 | Bet99 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| 1 | 60 | PASS | 690 | 2496 | 1356 | 1362 |
| 1 | 90 | FAIL | 1349 | 2554 | 2914 | 3171 |
| 2 | 60 | PASS | 714 | 2062 | 1060 | 1066 |
| 2 | 90 | FAIL | 1402 | 2255 | 2256 | 2544 |
| 3 | 60 | PASS | 1136 | 2934 | 1206 | 1273 |
| 3 | 90 | FAIL | 1899 | 2536 | 2566 | 2796 |
| 4 | 60 | PASS | 1261 | 2438 | 1446 | 1500 |
| 4 | 90 | FAIL | 1738 | 2424 | 1780 | 2669 |
| 5 | 60 | PASS | 1244 | 2600 | 1209 | 1244 |
| 5 | 90 | FAIL | 1744 | 2416 | 2602 | 2906 |

Poll95/Poll99 and Bet95/Bet99 are poll and wager p95/p99 latencies. [2]

| Run | Players | Max gap ms | Stale clients | Wallet errors |
| --- | ---: | ---: | ---: | ---: |
| 1 | 60 | 5058 | 0 | 0 |
| 1 | 90 | 6223 | 0 | 0 |
| 2 | 60 | 5033 | 0 | 0 |
| 2 | 90 | 5109 | 0 | 0 |
| 3 | 60 | 5483 | 0 | 0 |
| 3 | 90 | 5710 | 0 | 0 |
| 4 | 60 | 5045 | 0 | 0 |
| 4 | 90 | 5490 | 0 | 0 |
| 5 | 60 | 5010 | 0 | 0 |
| 5 | 90 | 5611 | 0 | 0 |

Database-await time is compared with total wager latency below. These are
wall times and include waits; they are not database CPU measurements. [1, 2]

| Run | Players | Bet DB p95 | Bet total p95 | Poll DB p95 |
| --- | ---: | ---: | ---: | ---: |
| 1 | 60 | 1241 | 1356 | 527 |
| 1 | 90 | 1420 | 2914 | 1034 |
| 2 | 60 | 941 | 1060 | 445 |
| 2 | 90 | 1485 | 2256 | 1063 |
| 3 | 60 | 1103 | 1206 | 942 |
| 3 | 90 | 1898 | 2566 | 1445 |
| 4 | 60 | 1316 | 1446 | 710 |
| 4 | 90 | 1440 | 1780 | 1205 |
| 5 | 60 | 1110 | 1209 | 817 |
| 5 | 90 | 1547 | 2602 | 1293 |

Generator resource observations for each level: CPU use is average cores
consumed by the generator process; RSS is its resident memory. [1, 2]

| Run | Players | CPU cores | RSS MiB | Loop p99 ms |
| --- | ---: | ---: | ---: | ---: |
| 1 | 60 | 0.044 | 164.9 | 34.8 |
| 1 | 90 | 0.058 | 195.9 | 34.9 |
| 2 | 60 | 0.040 | 192.4 | 34.4 |
| 2 | 90 | 0.059 | 200.6 | 35.1 |
| 3 | 60 | 0.034 | 199.3 | 35.0 |
| 3 | 90 | 0.060 | 202.8 | 35.2 |
| 4 | 60 | 0.034 | 196.2 | 34.4 |
| 4 | 90 | 0.055 | 200.2 | 34.8 |
| 5 | 60 | 0.039 | 201.8 | 34.7 |
| 5 | 90 | 0.055 | 211.1 | 35.2 |

Completed game-request rate excludes cancelled polls, preflight requests
and owner-control traffic. Steady polling plus wager actions forms this
measured workload; it is not a universal requests-per-player estimate. [2]

| Run | Players | Completed game req/s |
| --- | ---: | ---: |
| 1 | 60 | 32.04 |
| 1 | 90 | 45.60 |
| 2 | 60 | 32.25 |
| 2 | 90 | 45.24 |
| 3 | 60 | 30.80 |
| 3 | 90 | 43.56 |
| 4 | 60 | 31.06 |
| 4 | 90 | 44.38 |
| 5 | 60 | 30.54 |
| 5 | 90 | 44.24 |

## Server specifications and evidence

| Item | Observed configuration |
| --- | --- |
| Target | Live URL in the command above |
| Deployment measured | Sites version 16 |
| Backend source | `f1c03d86e1ae330a992cd43660d353760c936d2f` |
| Runtime | Cloudflare Workers; compiled Rust WebAssembly |
| Database | Sites D1, binding `DB`; not PostgreSQL |
| Physical CPU / cores / RAM / disk | Not exposed by Sites |
| Worker memory ceiling | 128 MB per isolate; not total server RAM |
| D1 query execution | Sequential within each database |
| Exact Sites plan quotas | Not exposed; no assumed Free or Paid plan |
| Simulation room allowance | 100 rooms / 600 seats during each run |
| Betting window | 20 seconds |
| Settlement due | From second 27 |
| Round duration | 30 seconds |
| Campaign start | 24 Oct 2026, 19:45:43 |
| Campaign finish | 24 Oct 2026, 20:10:45 |

Server configuration comes from the hosting manifest, route and deployed
source. Published platform limits are from Cloudflare, not measured physical
hardware specifications. There is no SSH or physical-host telemetry exposed
by the Sites interfaces used here. [3, 4, 5]

## Load generator and client scope

| Item | Observed value |
| --- | --- |
| Generator CPU | 12th Gen Intel(R) Core(TM) i5-12600KF |
| Logical CPUs | 16 |
| Memory | 15.80 GiB |
| OS / architecture | win32 10.0.26200 / x64 |
| Node | v24.21.0 |

Client controller SHA-256:

```text
0305faea81343fea812f772368429cbc13e4352f970ac659bacb49829823d9c8
```

These are the testing computer specifications, not the Sites server. The
actual client multiplayer controller runs with account/network and DOM
stubs, using real HTTPS and the live server clock. Its polling, freshness,
busy state and wager cancellation execute as in the client. Rendering and
physical Android/Brave performance are not measured. The final campaign
emulates browser CORS preflight; Node HTTP connection management differs
from a browser. Admission and warmup are recorded separately.
Password/login/signup throughput is excluded: labelled sessions are created
before gameplay. A mature history corpus and fault injection are separate
campaigns; this report does not claim those results. [1, 2]

Admission was paced at eight simultaneous joins. The measured capacity is
for steady gameplay after warmup; a mass login or reconnect wave is a
separate workload and is not certified here. [1]

Normal authentication still has a shared-IP allowance of 60 attempts per
15 minutes across authentication actions. Pre-provisioned simulation sessions
do not measure a large login or registration wave behind one IP address.
This is a separate admission constraint, not a gameplay throughput result.
The visitor POST allowance remains 120 requests per minute. [6]

## Optimisations and acceptance criteria

Ordinary room polls use seven SQL statements, down from the previously
verified nine (22.2% fewer). Seat validation and heartbeat are one operation;
the requesting player is read in the same query as the six room seats.
The normal poll still writes its rate-limit count and seat presence. [6]

Cleanup uses a database-wide minute claim instead of four deletes per
visitor. Expiry indexes support those deletes. Each client chooses a
refresh interval from 1,900–2,099 ms to spread concurrent requests. Existing
wager validation, wallet revision checks and settlement transactions remain
the authority for balances and payment records. [6, 7]

Completed concurrent settlements and repeated requests now return saved
wallet state without writing another revision. A production trial exposed
one false wallet-conflict response at 60 players; a regression test now
forces twelve racing settlements and verifies one record and no redundant
revision increments. [6]

A level passes only with poll p95 <= 2,000 ms and p99 <= 5,000 ms; wager p95
<= 1,500 ms and p99 <= 4,000 ms; no failed game requests, stale clients,
expired seats, missing scheduled actions or integrity errors. At least 80%
of the expected poll cadence must complete. The generator must stay below
0.85 CPU core and 100 ms event-loop p99. These are declared test criteria,
not hosting guarantees. [1]

Every player places three wager actions per measured round, including a
straight bet at 17.5 seconds. Every twentieth player repeats a wager
reference, including one player at the smallest levels, to check duplicate
protection. The audit independently recalculates gross return,
net profit and wallet balance, and checks unique settlements and retention
of acknowledged wagers. Only labelled simulation records are inspected and
removed. Cleanup preserves unsettled wagers until normal settlement. [1, 7]

## Reproducible records and remaining limits

Raw summary: [summary](perf/results/2026-10-24-sites-v16-final/summary.json).
Each run also has a separate JSON file
in the same directory, including errors, database-wait timings, generator
resource measurements and integrity findings. Database timing is time
awaiting database calls; it is not database CPU time. [1, 2]

Refine levels between the last pass and first failure to narrow the bound.
Use `--rounds 120` at the intended operating count for an hour-long soak.
Keep capacity headroom for normal variation and unexpected reconnection
waves. PostgreSQL/VPS capacity requires a separate campaign on that actual
deployment, with its server specifications recorded. [1]

[INFERRED] The growing database-await and end-to-end times, alongside the
small sampled Worker CPU times, point to database/network waiting as a
constraint worth investigating next. This experiment does not isolate SQL
execution from database transport, queuing or client transport. It does
not establish a physical CPU or RAM shortage. [2, 4, 5]

## Regression verification

The frontend suite passed 114 checks. The backend contract and Rust/Wasm
suite passed 37 checks, including the forced settlement race. Simulation
payout/audit checks and VPS deployment-tool checks passed. The PostgreSQL
SQL translation check passed; eight PostgreSQL integration tests were
skipped without a configured test database. No PostgreSQL capacity result
is inferred from these checks. The local HTTP harness also passed with
six disposable players, browser preflights and normal account cleanup.

Re-run the relevant checks from the frontend and backend source folders:

```sh
# From rou
npm test
# From sites-server
npm run test:rust
node --test perf/simulate.test.mjs vps/test/deploy.test.mjs
node --test vps/test/postgres.test.mjs
node perf/local-smoke.mjs
```

## Preliminary short sweeps

Five earlier one-round sweeps were retained as exploratory evidence.
They produced varying latency, including a failed wager-latency criterion
at 12 players in one trial. That is not evidence of a zero-player capacity.
It justified longer warmed trials and more samples for the final result.
Raw exploratory results:
[summary](perf/results/2026-10-24-sites-v14/summary.json).

| Run | Highest passing level | First failing level |
| --- | ---: | ---: |
| 1 | 60 | 120 |
| 2 | 30 | 60 |
| 3 | 60 | 120 |
| 4 | 0 | 12 |
| 5 | 60 | 120 |

The exploratory controls also exposed D1 numeric JSON binding in temporary
room-limit restoration: the raw cleanup flags correctly retain that failure.
All simulation accounts were removed. The integer binding was corrected
before the final campaign; final cleanup flags verify restoration. [7]

## Provider invocation samples

The Sites log interface exposes invocation CPU time and wall time, but not
physical CPU allocation, memory utilisation or disk specifications. These
are small samples during each run, not full-run CPU percentiles. Waiting
for database/network I/O does not count as Worker CPU time. [4]

| Sample | N | CPU p50 | CPU p95 | Wall p50 | Wall p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| run-1 | 25 | 4 | 6 | 208 | 385 |
| run-2 | 25 | 4 | 6 | 173 | 305 |
| run-3 | 25 | 5 | 8 | 591 | 803 |
| run-4 | 25 | 4 | 6 | 316 | 437 |
| run-5 | 25 | 5 | 13 | 450 | 1608 |

Source: [samples](perf/results/2026-10-24-sites-v16-final/provider.json).
Only timestamps, outcomes and timing fields are retained. Request headers,
credentials and user data were excluded.

## Concurrency defect found during validation

An earlier warmed campaign completed three repetitions and was stopped
during the fourth after a 60-player stage returned one HTTP 409 wallet
conflict. All accepted wagers and balances remained correct. Competing
settlement requests were writing another revision even when the wager
had already settled. The redundant write was removed before the final
five-run campaign. No payout rule or refund policy was changed. [6]

That interrupted campaign is preserved as
[evidence](perf/results/2026-10-24-sites-v15-steady/summary.json).
It is not counted as the final five repetitions. All of its labelled
accounts were removed and the prior room allowance restored.

## Post-test configuration

The room allowance was restored to 10 rooms. The active simulation
state was removed. The temporary performance key, expiry and capacity
override were removed from Sites configuration revision 4.
The previous application settings were preserved. After deploying that
configuration, the old key must receive HTTP 403 from the protected
`--probe-disabled` check. See `perf/README.md` for the command.

Configuration evidence:
[restoration](perf/results/2026-10-24-sites-v16-final/restoration.json).

## Sources

1. `perf/simulate.mjs`, `perf/simulate.test.mjs`, `perf/README.md`.
2. `perf/results/2026-10-24-sites-v16-final/summary.json` and neighbouring
per-run JSON files.
3. `.openai/hosting.json`, `app/api/account/[action]/route.ts`,
`rust/worker.mjs`.
4. <https://developers.cloudflare.com/workers/platform/limits/>.
5. <https://developers.cloudflare.com/d1/platform/limits/>.
6. `test/rust-performance.test.mjs`, `rust/src/room.rs`, `rust/src/service.rs`.
   The old nine-statement check is in commit `bb7f0d4` at the same test path.
7. `rust/src/performance.rs`, `test/rust-performance-controls.test.mjs`.
