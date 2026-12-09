# Rust backend on Sites

From the backend checkout, with Rust and wasm-bindgen on PATH:

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.117 --locked
cargo test --manifest-path rust/Cargo.toml
npm run build
npm run test:rust
```

Expected: four native Rust model checks, 16 API contract checks, a database
cutover/rollback check, and a production Sites Worker build. Rust 1.99.1
was used for the initial migration. `Cargo.lock` pins dependencies; the
binding generator must match the pinned wasm-bindgen version, 0.2.117.
`CARGO_BIN` and `WASM_BINDGEN_BIN` can select installed executables.

The production account route imports `rust/worker.mjs`, which initializes
the compiled Rust WebAssembly module. Rust handles validation, sessions,
authorization, wallet updates, orders, collectibles, roulette seating,
draws, settlement, operator controls and recorded RNG databases.

`rust/service.mjs` is the hosting I/O bridge: it passes HTTP data to Rust,
executes Rust's SQL through the Sites D1 binding, obtains cryptographic
random bytes, calls the existing asynchronous scrypt primitive, and sends
email requests. Password format and scrypt parameters are preserved.
No application actions are dispatched through the old JavaScript service.
The Vinext/Sites hosting integration remains in place.

The database schema and SQL migrations are unchanged. Existing profiles,
sessions, password hashes, wallet balances, raw records, pending orders
and operator secrets are reused. The current Site identity and public
audience must be preserved when publishing. HTTP paths and frontend
request/response fields stay compatible. Responses include
`X-Atelier-Backend: rust`; the session endpoint also reports `backend`.

## Files and boundary

| File | Responsibility |
| --- | --- |
| `src/model.rs` | Validation, purchase rules, wealth and bet payouts. |
| `src/service.rs` | HTTP API, account lifecycle and wallet updates. |
| `src/room.rs` | Shared clock, six seats, draws and settlement. |
| `src/admin.rs` | Operator authorization, users, RNG and Start/Stop. |
| `service.mjs` | Hosting and database/crypto/email I/O. |
| `worker.mjs` | Worker WebAssembly initialization. |
| `node.mjs` | Initialize the same Wasm for tests and local preview. |

`handle(input, host)` is the sole exported Rust request entrypoint. Input
is a server-created JSON envelope containing method, URL, headers, body
and selected runtime configuration. Its result is a JSON envelope with
status, headers and body. These envelopes remain inside the server.
The host implements `query`, `batch`, `derive`, `mail`, `random`, `now`,
`clock` and `log`; their arguments originate in Rust server code.

`pkg/` and `target/` are generated and ignored. Build before running the
preview or Rust contract checks. The unchanged JavaScript implementation
in `lib/` remains a compatibility reference for migration testing and a
known rollback target; it is absent from the production account route.

## Worker smoke check

With a disposable local Worker database initialized and listening:

```powershell
node scripts/smoke-rust-worker.mjs http://127.0.0.1:8791
```

Expected: two disposable accounts are created, a simulated checkout and
repeat collectible purchases pass, two players share a draw and settle
once, then both accounts are removed. Against the hosted test API, pass
its HTTPS origin instead. The check respects an operator's persisted
Stop state and requires labelled test-code mode. It never changes the
operator's accounts, RNG source or Start/Stop setting.

The cutover/rollback check proves schema compatibility with the old
implementation. To roll back production, deploy the previously saved
Sites version 6; do not replace or reset its database.

This migration does not add real billing, email delivery, scheduled
background jobs or the unfinished full multiplayer Insights report.
The Sites API still runs on demand; persistent Start/Stop controls game
availability.

## Pending wagers at login

Sign in normally after an interruption. Once credentials are validated,
fresh logins settle overdue accepted wagers before returning the wallet.
Restoring a saved session also checks settlement. Rounds still before
second 27 remain pending. Source: `src/service.rs` and `src/room.rs`.

Temporary settlement failures return the existing retry error and leave
the wager saved. Signing in again retries settlement; a lost response after
a committed payment cannot pay twice. The record and wallet update remain
one transaction with the existing revision guard. Connection failures do
not issue refunds. Source: `src/service.rs` and
`../test/rust-login-settlement.test.mjs`.
