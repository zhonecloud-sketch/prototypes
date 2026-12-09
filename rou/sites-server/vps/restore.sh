#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  printf 'Usage: sh restore.sh /path/to/atelier.dump\n' >&2
  exit 1
fi
docker compose stop api proxy
# No --clean: an occupied target fails and the whole restore rolls back.
docker compose exec -T db sh -c \
  'exec pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --exit-on-error --single-transaction' \
  < "$1"
printf 'Restore completed. Start API and proxy with docker compose up -d.\n'
