# Production multiplayer simulation

From `sites-server`, with Node.js 24 or later:

```sh
node perf/simulate.mjs --base https://YOUR-BACKEND \
  --origin https://YOUR-FRONTEND --runs 5 \
  --levels 30,60,120,240,480,600 --rounds 3 \
  --client-source ../client/multiplayer.js --deployment VERSION --key-stdin
```

Supply one JSON line containing `{"key":"TEMPORARY_OWNER_KEY"}` through
hidden stdin. Alternatively use the `PERF_TEST_KEY` environment variable.
Do not put the key in command arguments, reports or source control. [1]

Expected: each level prints PASS or FAIL, then each repetition cleans its
labelled accounts. `perf/results/<timestamp>/summary.json` and five run JSON
files contain measurements, integrity checks and cleanup outcomes. Failure
stops escalation in that repetition. A common passing count is the lowest
highest-passing count across all five repetitions. A highest level passing
means the tested ceiling was reached; it is not the hardware's maximum. [1]

## Enable the owner controls

Generate a cryptographically random 32-byte hexadecimal key and its SHA-256.
Set `PERF_TEST_KEY_HASH` to that hash as a backend secret, and set
`PERF_TEST_UNTIL` to an expiry in Unix milliseconds within the next 24 hours.
For a 600-seat test, temporarily set `ROOM_CAPACITY_LIMIT=100`. Deploy these
settings with the tested source. Preserve previous values for restoration.
The controls are disabled when the hash is absent or the expiry has passed.
They require the owner key on every control request. No ordinary login or
game request receives an authentication exception. [2]

`start` temporarily raises the saved room allowance, preserving Start/Stop.
Only one simulation may own that allowance at a time. Its accounts have
`perf-<run UUID>-<index>` IDs, `example.test` emails, disabled password login
and short-lived sessions. Normal HTTPS room endpoints handle their wagers
and settlements. `inspect` reads only that run; `purge` refuses pending
wagers. `finish` restores the previous room count if higher rooms have no
active players and an operator has not changed the allowance. Inspect a
false `capacityRestored` outcome before changing a live room limit. [2]

After testing, remove the two performance environment variables and restore
the capacity allowance. Deploy the settings and verify the control endpoint
returns 403. Keep reports and clean up any interrupted run before disabling
its key. The simulation does not compress or deploy a VPS package. [1, 2]

## Workload and interpretation

The harness warms each level before collecting three full rounds by default.
Admission/warmup results are saved separately. Per-client browser CORS
preflights are emulated over HTTPS and cached for ten minutes. Five failed
game requests stop that level early. The harness loads the actual
`createMultiplayer` client controller and
records its source hash. It supplies only account/network and DOM stubs;
the controller's polling, freshness, wager cancellation and busy rules run
unchanged. It uses actual HTTPS requests and elapsed 30-second rounds. Each
player adds red and even bets, then a straight bet near betting close.
Every twentieth player repeats a wager with the same reference to exercise
duplicate protection, including one player at the smallest levels. Inspection
recalculates gross return, net,
balance, record uniqueness and preservation of acknowledged wagers. [1, 3]

Thresholds are explicit in `simulate.mjs`: poll p95 <= 2,000 ms and p99 <=
5,000 ms; wager p95 <= 1,500 ms and p99 <= 4,000 ms; no failed game requests,
stale clients, expired seats, missing accepted actions or integrity errors.
Polling must complete at least 80% of its expected cadence. Generator CPU
use must stay below 0.85 core and event-loop p99 below 100 ms. These are test
acceptance criteria, not a provider service guarantee. [1]

Use `--rounds 1` for exploratory sweeps. Use `--rounds 120` at a selected
level for a one-hour soak. Refine `--levels` between the last passing and
first failing counts. A single load-generator location does not certify
worldwide network latency. Password/signup, browser rendering, physical
Android performance, outage recovery and a mature history corpus require
separate campaigns; they are not claimed by the default result. For a
packaged VPS, point `--client-source` to the published multiplayer JavaScript
URL or a matching local copy and record PostgreSQL/server specs separately.
[1, 3]

Admission is paced at eight simultaneous join requests. This measures
steady gameplay after warmup; mass login/reconnection waves require their
own workload and are not certified by the default result.

The controller allows one poll at a time, as real clients do. Slow responses
therefore lower offered traffic; the completion and freshness checks prevent
that reduction from being mistaken for a pass. The generator records its own
CPU, memory and scheduling delay so its ceiling is not called a server limit.
`Server-Timing` measures database-await and application wall time; it is not
the host's CPU execution time. [1, 4]

## Interrupted cleanup

With the same enabled owner key:

```sh
node perf/simulate.mjs --base https://YOUR-BACKEND \
  --origin https://YOUR-FRONTEND --cleanup-run RUN_UUID --key-stdin
```

This recovers only labelled wagers using normal server settlement, then
removes those accounts. It never substitutes refunds for failed settlement.
If the server is down, restore service and retry before removing the key.
No credentials are written to report files. [1, 2]

After removing the temporary settings and deploying them, use the old key
with `--probe-disabled` to verify HTTP 403 without creating a new run:

```sh
node perf/simulate.mjs --base https://YOUR-BACKEND \
  --origin https://YOUR-FRONTEND --probe-disabled --key-stdin
```

Generate `server_perf.md` from a completed five-run result:

```sh
node perf/report.mjs perf/results/RUN_DIRECTORY/summary.json server_perf.md
```

Optional following arguments attach an exploratory summary, sanitised
provider samples and an interrupted contention-trial summary, in that order.
A neighbouring `restoration.json`, when present, records the post-test
configuration checks. Incomplete or interrupted campaigns cannot be used
as the final five-run report.

## Sources

1. `simulate.mjs`, `simulate.test.mjs` in this directory.
2. `../rust/src/performance.rs`, `../test/rust-performance-controls.test.mjs`.
3. Frontend `rou/client/multiplayer.js`, `../rust/src/room.rs`.
4. `../rust/service.mjs`.
