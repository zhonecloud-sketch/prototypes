#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
trap 'printf "Setup stopped at line %s. Existing data and releases are retained; inspect the error above.\n" "$LINENO" >&2' ERR

base=${1:?Installation folder required}
upload=${2:?Upload folder required}
release=${3:?Release name required}
digest=${4:?SHA-256 required}
database=${5:-none}
[[ $EUID = 0 ]] || { echo 'Root or passwordless sudo is required.' >&2; exit 1; }
[[ $base =~ ^/(opt|srv)/[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$ ]]
[[ $upload =~ ^/tmp/atelier-upload\.[a-zA-Z0-9]+$ ]]
[[ $release =~ ^atelier-vps-[a-zA-Z0-9-]+$ && $digest =~ ^[a-f0-9]{64}$ ]]
[[ $database =~ ^(none|database\.(dump|sql|sqlite))$ ]]
. /etc/os-release
case "$ID:${VERSION_ID}" in
  ubuntu:22.04|ubuntu:24.04|ubuntu:26.04|ubuntu:26.10|debian:12|debian:13) ;;
  *) echo 'Automatic setup supports Ubuntu 22.04/24.04/26.04/26.10 and Debian 12/13.' >&2; exit 1 ;;
esac
export DEBIAN_FRONTEND=noninteractive
missing=()
for item in curl ca-certificates python3 tar util-linux; do
  dpkg-query -W -f='${Status}' "$item" 2>/dev/null | grep -q 'install ok installed' || missing+=("$item")
done
if ((${#missing[@]})); then apt-get update; apt-get install -y "${missing[@]}"; fi

if [[ -d $base && ! -f $base/.atelier-managed && -n $(find "$base" -mindepth 1 -maxdepth 1 -print -quit) ]]; then
  echo 'Installation folder is occupied by an unmanaged installation. Use a new folder and import a backup.' >&2; exit 1
fi
mkdir -p "$base"
exec 9>"$base/.deploy.lock"
flock -n 9 || { echo 'Another deployment is already running.' >&2; exit 1; }
touch "$base/.atelier-managed"
mkdir -p "$base/releases" "$base/shared/data" "$base/shared/backups"
[[ ! -e $base/releases/$release ]]
if [[ $database != none && -L $base/current ]]; then
  echo 'Database import is only allowed on a new installation.' >&2; exit 1
fi
printf '%s  %s\n' "$digest" "$upload/release.tar.gz" | sha256sum --check --status
# Reject paths and links that could escape the new release directory.
python3 - "$upload/release.tar.gz" "$release" <<'PY'
import sys, tarfile, pathlib
with tarfile.open(sys.argv[1]) as archive:
    for entry in archive:
        path = pathlib.PurePosixPath(entry.name)
        if path.is_absolute() or '..' in path.parts or not path.parts or path.parts[0] != sys.argv[2] or not (entry.isfile() or entry.isdir()):
            raise SystemExit('Unsafe release archive member')
PY
tar -xzf "$upload/release.tar.gz" -C "$base/releases" --no-same-owner --no-same-permissions
target="$base/releases/$release"
# Source files must be readable by Docker's unprivileged node user. Do this
# before creating links to private settings/backups outside the release.
chmod -R u=rwX,go=rX "$target"
python3 "$target/vps/configure-vps.py" "$base" "$target" "$upload/settings.json"

if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  # Refuse to remove distribution packages or unrelated container runtimes.
  for item in docker.io docker-compose docker-compose-v2 podman-docker containerd runc; do
    if dpkg-query -W -f='${Status}' "$item" 2>/dev/null | grep -q 'install ok installed'; then
      echo "Conflicting package $item found. Resolve Docker installation before deploying." >&2; exit 1
    fi
  done
  echo 'Installing Docker Engine and Compose from the official apt repository.'
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/$ID
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
docker info >/dev/null
docker compose version
dc(){ docker compose --project-name atelier-roulette --project-directory "$target/vps" "$@"; }
dc config --quiet
echo 'Building the API image and checking the precompiled Rust module.'
dc build --pull api </dev/null
if [[ -L $base/current ]]; then
  previous=$(readlink -f "$base/current")
  [[ $previous == "$base/releases/"* ]]
  echo 'Taking a database backup before updating services.'
  bash "$previous/vps/backup.sh" "$base/shared/backups/before-$release.dump" </dev/null
  ln -sfn "$previous" "$base/previous"
fi
dc up -d --wait --wait-timeout 180 db </dev/null
if [[ $database == database.dump ]]; then
  echo 'Restoring the supplied PostgreSQL backup into the new database.'
  dc exec -T db sh -c 'exec pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --exit-on-error --single-transaction' < "$upload/$database"
elif [[ $database != none ]]; then
  echo 'Importing the supplied D1/SQLite export into the new database.'
  # The staging directory stays private; allow the container's node user to
  # read the individually mounted import file regardless of its source mode.
  chmod 0444 "$upload/$database"
  dc run --rm --no-deps -T -v "$upload/$database:/import/$database:ro" api node vps/import-sqlite.mjs "/import/$database" </dev/null
fi
dc up -d --wait --wait-timeout 240 </dev/null
curl --fail --silent --show-error http://127.0.0.1:8787/healthz
ln -sfn "$target" "$base/current"
domain=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["API_DOMAIN"])' "$base/shared/settings.json")
echo
echo 'Checking public HTTPS. DNS must point here and TCP ports 80/443 must be reachable.'
ready=0
for attempt in {1..12}; do
  if curl --fail --silent --show-error --connect-timeout 5 --max-time 10 "https://$domain/healthz"; then ready=1; break; fi
  sleep 5
done
[[ $ready = 1 ]] || { echo 'HTTPS is not ready. Check DNS, proxy logs and the VPS firewall, then retry.' >&2; exit 1; }
# Uploaded settings and optional database exports contain private information.
rm -f -- "$upload/settings.json" "$upload/release.tar.gz"
if [[ $database != none ]]; then rm -f -- "$upload/$database"; fi
rmdir -- "$upload"
echo
echo "Services are healthy. Current release: $base/current"
echo "Private settings/data/backups: $base/shared"
