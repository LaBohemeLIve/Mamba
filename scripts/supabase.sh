#!/usr/bin/env bash

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
token_file="$repo_root/.supabase-access-token"

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  if [[ ! -f "$token_file" ]]; then
    echo "Falta $token_file. Proporciona SUPABASE_ACCESS_TOKEN o crea el token local." >&2
    exit 1
  fi

  export SUPABASE_ACCESS_TOKEN
  SUPABASE_ACCESS_TOKEN="$(<"$token_file")"
fi

trap 'chmod 700 "$repo_root/supabase/.temp" 2>/dev/null || true; find "$repo_root/supabase/.temp" -type f -exec chmod 600 {} + 2>/dev/null || true' EXIT

"$repo_root/node_modules/.bin/supabase" "$@"
