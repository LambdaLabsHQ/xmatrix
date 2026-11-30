#!/usr/bin/env bash
# Stop any running kache daemon for the active cache directory and clear the
# ephemeral store so a second target on the same hosted VM can restore its own
# Actions cache archive cleanly without mixing stores.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cache_dir="${KACHE_CACHE_DIR:-$HOME/.cache/kache}"
bash "$script_dir/stop-kache-daemon.sh"

rm -rf "$cache_dir"
mkdir -p "$cache_dir"
