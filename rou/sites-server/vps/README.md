# Atelier Roulette VPS package

On your Windows computer, double-click **Open VPS Manager.cmd** in this folder.
Alternatively, with Node.js 24 or later installed:

```sh
npm run manager
```

Expected: a local browser window with **Create package only**, **Check
connection**, and **Package & deploy**. Opening the manager creates no archive.
Keep its console window open until the action finishes. No npm installation is
needed to run the manager itself; it uses Node's built-in libraries. [11]

The manager packages only when you click a packaging action. Each deployment
builds a fresh archive from the current source, rather than reusing an older
archive. Finish editing the source before starting. JavaScript/server changes
need a fresh package; Rust changes also need **Rebuild Rust module** first.
That rebuild requires the existing Rust toolchain and pinned wasm-bindgen CLI
described below. The GUI checks artifact freshness and local SSH/SCP/tar tools.
Packages and SHA-256 sidecars are written under `sites-server/releases/`. [10, 11]

For **Package & deploy**:

1. Enter the VPS hostname/IP, SSH user, port and optional private key path.
   The key stays on your computer. Use root or passwordless sudo; encrypted
   keys must already be unlocked in your SSH agent. SSH host checking stays
   enabled. Verify the host fingerprint with your VPS provider, then connect
   once with your SSH client to add the verified host to `known_hosts`.
2. Enter the backend domain and frontend origin. Point DNS to the new VPS and
   allow inbound TCP 80/443 in the provider firewall. Keep the SSH port open.
   Choose an installation folder such as `/opt/atelier-roulette`. This manager
   runs one Atelier Compose installation per VPS; use a fresh, dedicated VPS.
3. Expand **Administrator setup** if operator access is needed. Registration
   codes appear in the game; password changes require the current password.
   No email setup is needed. Blank fields retain saved administrator settings.
4. Optionally select an existing database export by entering its full local
   path under **Move existing player data**. This is allowed only on a new
   installation. PostgreSQL custom-format `.dump` files and D1/SQLite `.sql`,
   `.sqlite` or `.db` exports are supported. Hosted D1 data must be exported
   separately; packaging does not retrieve it.
5. Click **Check connection**, then **Package & deploy**. Watch Activity for
   progress. Do not close the manager/console during deployment. If interrupted,
   inspect the VPS before retrying; a disconnected local client does not prove
   that remote setup has stopped. [11]

Expected: **Completed**, the verified HTTPS address, and the local archive path.
The installer supports Ubuntu 22.04/24.04/26.04/26.10 and Debian 12/13. It installs
missing host tools and Docker Engine/Compose from Docker's signed apt repository,
installs the locked Node dependencies inside the image, then starts PostgreSQL,
the Rust API and Caddy. It does not remove conflicting container packages or
replace firewall rules. Conflicts and errors stop setup and appear in Activity.
Public verification checks the exact release ID, database/API health and frontend
CORS access, so DNS pointing to an older healthy server cannot pass. It also
checks that the account API uses on-screen registration codes.
See [../ACCOUNT_SETUP.md](../ACCOUNT_SETUP.md) for account behavior. [11, 12]

The remote layout is:

```text
/opt/atelier-roulette/
  current -> releases/atelier-vps-<timestamp>
  previous -> releases/<previous release, after an update>
  releases/                         editable source releases
  shared/.env                       private generated Compose settings
  shared/settings.json              private settings retained on updates
  shared/data/                      PostgreSQL and Caddy persistent files
  shared/backups/                   automatic backups before updates
```

Updates keep the same database storage and take a logical database backup
before replacing services. Migrations still run automatically at API startup.
Previous private settings are saved beside the database backup before changes.
Failures retain the source releases, data and backups for inspection. There is
no automatic database rollback: a migration may require restoring its matching
backup along with older code. Test migrations on restored data before updating
a live VPS. Private upload files are deleted after successful remote setup;
failed attempts may leave a private `/tmp/atelier-upload.*` directory to remove
after diagnosis. The manager does not store local connection profiles or private keys. Do not share its private local launch link while it is running. [11]

For GUI-managed installations, adjust advanced values such as `DB_POOL_SIZE`
and `ROOM_CAPACITY_LIMIT` in `shared/settings.json`; the manager regenerates
`shared/.env` at deployment. Edit source files locally and deploy a new release
for application changes. [11]

After verification, cut over the frontend as described below. Existing Sites
hosting and the frontend's configured backend are not changed by this manager.

## Manual Linux startup

From this `vps` directory on a Linux VPS with Docker Engine and Compose:

```sh
cp .env.example .env
# Edit .env: set the API domain, frontend origin, database password and admin.
docker compose up -d --build
curl http://127.0.0.1:8787/healthz
```

Expected health response:

```json
{"ok":true,"backend":"rust","database":"postgresql","release":"manual"}
```

Point the API domain's DNS at the VPS and allow ports 80/443. The proxy obtains
HTTPS certificates. PostgreSQL is private to the Compose network; the API's
diagnostic port is bound to localhost. These settings are in `compose.yaml`
and `Caddyfile`. Docker Compose manages the API, database and proxy together.
[1, 2]

The application source, precompiled Rust WebAssembly, database migrations,
recorded archive, dependency locks and deployment files are all inside the
release's `sites-server` folder. Docker installs the Linux Node dependencies;
running a release does not require a Rust compiler. The PostgreSQL driver uses
a bounded connection pool rather than one database connection per player.
[3, 4]

## Configure the release

Copy `.env.example` to `.env` and supply real values. `.env` is ignored by Git
and excluded from release archives. Keep an independent secure copy for a move.

| Setting | Purpose |
| --- | --- |
| `API_DOMAIN` | Backend DNS name, without a scheme or path. |
| `FRONTEND_ORIGIN` | Frontend origin, e.g. `https://zhonecloud-sketch.github.io`. |
| `POSTGRES_PASSWORD` | A long random database password. |
| `ADMIN_EMAILS` | Existing operator account email allowlist. |
| `ADMIN_KEY_HASH` | SHA-256 of the private operator key. |
| `DB_POOL_SIZE` | Total pool size per API process; default 20. |
| `ROOM_CAPACITY_LIMIT` | Maximum permitted room setting; default ceiling 100. |

The saved game-room limit still defaults to ten. For a 500-player target,
set **Maximum game rooms** to at least 84 in developer controls (six seats
per room). This changes capacity allowance; it does not certify throughput.
Run the integration/load checks on the actual VPS before increasing its load.
The existing recorded calendar, settlement rules and simulated purchases are
preserved. [3, 5]

The frontend can remain on GitHub Pages. At cutover, change the production
origin in `rou/client/account-api.js` to `https://<API_DOMAIN>` and refresh its
import cache versions. The API paths remain `/api/account/<action>`. Do not
include the frontend's `/prototypes/rou/` path in `FRONTEND_ORIGIN`. [3]

## Import the current D1 database

Use an export of the actual hosted database, not the local Wrangler preview.
The hosting platform's database export/access must be arranged separately.
This package contains no live accounts or private runtime secrets.

Before starting the API on a fresh VPS:

```sh
docker compose up -d db
docker compose build api
docker compose run --rm --no-deps \
  -v "$PWD/exported.sql:/import/exported.sql:ro" \
  api node vps/import-sqlite.mjs /import/exported.sql
docker compose up -d
```

Expected: per-table imported row counts, followed by a healthy API. The import
accepts a SQLite database file or SQLite SQL export. It imports all application
tables in one transaction and refuses an occupied target. It preserves wallet
integers, password hashes, ownership/profile JSON, sessions, existing draws,
runtime settings and history cursor values present in the source SQLite file.
An SQL dump may reconstruct different implicit SQLite rowids; restart any
in-progress Insights download after that cutover. [6]

For a real cutover, first quiesce all writes on the old backend and settle
accepted wagers, then take the final export. Stopping multiplayer alone does
not stop account or shop writes. After import, compare player/table counts,
balances, ownership and accepted draw history before switching the frontend.
Keep the old export and deployment available for rollback; do not let both
backends accept independent writes after the switch.

## Backup and restore for another VPS

Create a portable logical database dump from the running installation:

```sh
sh backup.sh
```

Expected: a private `backups/atelier-<timestamp>.dump` file. `pg_dump` produces
a consistent logical export. Source releases never include this private file.
Copy the release folder, `.env` securely, and the selected dump to the new VPS.
Do not copy a running PostgreSQL data directory as a migration backup. [7]

On the new VPS, start only the database, restore, then start the application:

```sh
docker compose up -d db
sh restore.sh /path/to/atelier.dump
docker compose up -d --build
```

Expected: restored tables and balances, followed by a healthy API. Restore is
for an empty application database and does not drop existing application data.
It stops the API/proxy first and restores in one transaction. Change DNS for
the backend domain after checking the restored installation. Keeping the same
API domain avoids another frontend URL change. The dump contains this one
application database; Compose recreates its configured database role. [7, 8]

Manual installations keep persistent PostgreSQL and proxy files under
`vps/data/`. GUI-managed installations use `shared/data/` instead. Both are
excluded from source releases. Maintain off-server backups as well as the
local transfer dump.

## Make improvements and publish a new package

The release includes editable Rust and JavaScript source. Change game rules
in `rust/src/`, hosting/database behavior in `vps/`, and settings in `.env`.
Add new PostgreSQL migrations under `vps/migrations/`; never edit an already
applied migration. Startup checks migration hashes and applies new files
transactionally. The adapter fails explicitly for new unported SQLite JSON
expressions, so database differences are covered by tests rather than silently
changing a wallet operation. [3, 4, 9]

After Rust or embedded archive changes, install Rust's
`wasm32-unknown-unknown` target and wasm-bindgen CLI 0.2.117, then run:

```sh
npm ci
npm run wasm:build
VPS_TEST_DATABASE_URL=postgresql://user:password@127.0.0.1/testdb npm test
npm run manager
```

For JavaScript-only changes, reuse the verified compiled module. `release`
checks the Rust source/archive and compiled module hashes, then creates a
folder and `.tar.gz` under `sites-server/releases/`. It rejects stale compiled
artifacts and excludes dependencies, live data, secrets and test runtimes.
Keep that release archive with its `release-manifest.json` in release storage.
The generated `rust/pkg` files are intentionally not normal Git source files.
[9, 10]

Tests create isolated schemas in the specified test database. Use a disposable
database account with schema-creation rights. Without `VPS_TEST_DATABASE_URL`,
database tests are explicitly skipped. The local 500-player test exercises
join/poll bursts with a bounded pool; it is not a certification of hosting,
network latency or sustained round-boundary load. [5]

For direct Node hosting, use Node 24+, `npm ci` in `vps`, and configure
`DATABASE_URL`, `PUBLIC_API_ORIGIN` and `FRONTEND_ORIGIN` in `.env`; then run
`npm start`. Supply an HTTPS reverse proxy separately. `TRUST_PROXY=1` is only
for a private proxy-to-API connection; direct Node mode defaults to trusting
the socket address. Compose supplies its private proxy configuration. [2, 3]

For manual installations, replace source files while preserving `.env`,
`data/` and `backups/`, take a backup, then run `docker compose up -d --build`.
Test new migrations against a restored backup before applying them to live
data. The current Sites hosting files and live frontend address are preserved
while this parallel package is prepared.

## Sources

1. `compose.yaml`, `Dockerfile`, `Caddyfile` in this directory.
2. `app.mjs`, `start.mjs` in this directory.
3. `../rust/service.mjs`, `../rust/src/service.rs`, frontend `account-api.js`.
4. `postgres.mjs` in this directory.
5. `test/postgres.test.mjs`, `../rust/src/room.rs`.
6. `import-sqlite.mjs` in this directory.
7. <https://www.postgresql.org/docs/17/app-pgdump.html>, `backup.sh`, `restore.sh`.
8. <https://www.postgresql.org/docs/17/app-pgrestore.html>.
9. `migrate.mjs`, `artifacts.mjs`, `build-wasm.mjs` in this directory.
10. `release.mjs`, `../scripts/build-rust.mjs`.
11. `manager.mjs`, `manager-ui/`, `deploy.mjs`, `install-vps.sh`,
    `configure-vps.py`, `test/deploy.test.mjs`, `test/configure_test.py`.
12. <https://docs.docker.com/engine/install/ubuntu/> and
    <https://docs.docker.com/engine/install/debian/>.
