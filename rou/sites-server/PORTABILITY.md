# Moving the Atelier Roulette backend

This directory preserves the Rust multiplayer backend, the Sites and VPS adapters, database migrations, dependency locks, and regression tests. This copy includes backend commit `7dfd8375b27f7bd3263d2e034c14a04fbc2fbe44`. The public source does not contain production secrets, a database export, or generated build outputs.

The 40 NPC profiles and their round-based join, leave, and cooldown logic live in `rust/src/npc.rs`. `rust/src/room.rs` advances the state on room requests and settles bets. There is no separate NPC scheduler to migrate. Both hosting adapters use the same Rust module and enforce a maximum of three NPCs per room.

## Build from a fresh clone

From the repository root, with Node.js 24+, the Rust `wasm32-unknown-unknown` target, and `wasm-bindgen-cli` 0.2.117 installed:

```sh
cd rou/sites-server/vps
npm run wasm:build
node --test ../test/rust-room-balance.test.mjs
```

The builder derives the Rust replay binary from the recorded numbers already tracked under `rou/assets/`. To prepare that binary without compiling or changing the public replay page, run `node rou/tools/prepare-recorded-feed.mjs --backend-only` from the repository root.

Follow [the VPS guide](vps/README.md) to package the backend, deploy it with PostgreSQL, and verify the API before switching the frontend origin. For a new Sites deployment, create a project-owned `DB` binding and supply a local `.openai/hosting.json` from the included example.

## Restore live state privately

Export the live database separately. The VPS importer copies player state, game records, and `runtime_state`, including `room-npcs:<room>` rows with NPC balances, sessions, and cooldowns. Older rows with five NPCs are compatible with the new roster. Keep the database export and production environment values outside Git. Restore them on the replacement server and verify room joins, round transitions, and settlement before pointing the live frontend to it.
