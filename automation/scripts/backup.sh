#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${BACKUP_DIR:?Set BACKUP_DIR to an existing encrypted directory outside the checkout}"
dest=$(realpath -e "$BACKUP_DIR")
root=$(cd "$(dirname "$0")/../.." && pwd -P)
case "$dest/" in "$root/"*) echo "Use a directory outside the checkout" >&2; exit 1 ;; esac
cd "$root"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file=$(mktemp "$dest/autoapply-$stamp-XXXXXXXX.dump")
compose=(docker compose --env-file .env.production -f compose.production.yaml)
"${compose[@]}" exec -T db pg_dump -U autoapply -Fc autoapply > "$file"
"${compose[@]}" exec -T db pg_restore --list < "$file" >/dev/null
sha256sum "$file" > "$file.sha256"
echo "Archive listing verified at $file"
