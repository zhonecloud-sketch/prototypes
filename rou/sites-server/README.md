# Atelier Roulette test server

For the standalone Rust/PostgreSQL VPS package, see [vps/README.md](vps/README.md).
The existing Sites deployment remains separate.

This Sites application runs the Rust account and shared-room service with D1
storage. It provides email accounts, test wallets, repeat collectible purchases,
simulated payments, account deletion and private gameplay records. The GitHub
frontend computes personal Insights from those records in a browser worker.

## Run and verify

Use Node 22.13 or newer. Install the locked dependencies through the Sites
installer, then run:

```text
node scripts/build-rust.mjs
npm run test:rust
node node_modules/typescript/bin/tsc --noEmit
node scripts/run-framework.mjs build
```

Apply `drizzle/0000_long_venus.sql` to a fresh local D1 preview database using
Wrangler and the generated `dist/server/wrangler.json`. Do not reapply it to
an initialized database. The Sites publishing flow applies hosted migrations.
Start local preview with `node scripts/run-framework.mjs dev --port 5178`.

## Required hosted setup

Preserve `.openai/hosting.json` and its project identity and D1 binding.
The existing Site is public so the GitHub frontend can reach its API. Preserve
its audience. Private account actions require an authenticated game session;
developer controls also require an authorised account and separate operator key.
The API validates request origins and accepts the configured GitHub origin.

Registration shows a six-digit security code in the client. Codes expire after
10 minutes and allow five attempts. Signed-in password changes require the
current password and sign out other devices. Signed-out password recovery is
unavailable. No email sender or provider credentials are required. See
[ACCOUNT_SETUP.md](ACCOUNT_SETUP.md) and the implementation in
[rust/src/service.rs](rust/src/service.rs).

All payments are simulated; do not enter or collect real card details.
Only successful orders grant chips/access. Each purchase request has an
idempotency reference; concurrent changes use a database revision check.
Every collectible copy contributes its paid chip value to wealth. Acquiring
an item converts chips into item value rather than increasing total wealth.

In the original rou checkout, `node scripts/sync-catalogue.mjs` copies the
approved catalogue and artwork into this server. The source is self-contained
for deployment; that maintenance command requires the parent rou checkout.

The frontend also supports separate solo play. Browser/Google Drive balances
are not imported into server accounts. No live billing is enabled.

## Recorded multiplayer calendar

Every newly created room draw uses `rust/data/2m-rng.bin`, generated from the
frontend's `assets/2m-rng.txt`. The fixed anchor is Sunday 18 October 2026,
00:00 GMT+8. One global 30-second slot advances one entry across all rooms.
Weeks contain 20,160 entries; calendar rollover never resets the cursor.
The archive loops at two million entries with an explicit repeated-data flag.
Stop/Start controls admissions and wagers without rewinding this calendar.

The source ID contains the numeric archive SHA-256, and the draw key contains
its original index. Repeated entries therefore remain identifiable in Insights.
Already persisted draws, including accepted wagers during deployment, retain
their original result. Operator imports support inspection and CRUD but cannot
replace or rewind the pinned multiplayer source.

From the parent roulette checkout, run `node tools/prepare-recorded-feed.mjs`
after an intentional archive update. Commit the generated binary and constants
with the Rust source. The script also generates the matching weekly real.html.
`test/rust-recorded-feed.test.mjs` checks Sunday rollover, wrap, cross-room
consistency, source protection and preservation of accepted draws.
