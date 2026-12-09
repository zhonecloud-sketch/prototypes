#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
mkdir -p backups
output=${1:-backups/atelier-$(date -u +%Y%m%dT%H%M%SZ).dump}
# A restrictive umask and noclobber protect an existing or private backup.
(
  umask 077
  set -C
  docker compose exec -T db sh -c \
    'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
    > "$output"
)
printf 'Backup written: %s\n' "$output"
