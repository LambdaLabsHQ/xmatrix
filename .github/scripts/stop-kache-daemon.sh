#!/usr/bin/env bash
# Stop any running kache daemon for the active cache directory and wait for its
# background writer process to exit before archiving or removing the store.
# Cargo exiting alone does not stop the daemon; archiving a live root caused
# tar exit code 1 ("file changed as we read it") and left caches stale.
set -euo pipefail

if [ -z "${RUSTC_WRAPPER:-}" ]; then
  exit 0
fi

cache_dir="${KACHE_CACHE_DIR:-$HOME/.cache/kache}"
state_file="$cache_dir/daemon.state.json"
daemon_running=""

if [ ! -f "$state_file" ]; then
  # kache v2+ places IPC state outside the cache store (`~/.kache-ipc/<hash>/d.state.json`)
  # and reports its live status and socket path via `daemon status --json`.
  status_json="$("$RUSTC_WRAPPER" daemon status --json 2>/dev/null || true)"
  if printf '%s' "$status_json" | grep -Eq '"daemon_running"[[:space:]]*:[[:space:]]*true'; then
    daemon_running="true"
    socket_path="$(printf '%s' "$status_json" | sed -n 's/.*"socket"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 || true)"
    if [ -n "$socket_path" ]; then
      ipc_state_file="$(dirname "$socket_path")/d.state.json"
      if [ -f "$ipc_state_file" ]; then
        state_file="$ipc_state_file"
      fi
    fi
  else
    exit 0
  fi
fi

timeout_seconds="${KACHE_DAEMON_STOP_TIMEOUT_SECONDS:-45}"
poll_interval="${KACHE_DAEMON_STOP_POLL_INTERVAL_SECONDS:-0.5}"

pid=""
if [ -f "$state_file" ]; then
  pid="$(sed -n 's/.*"pid"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$state_file" 2>/dev/null | head -n 1 || true)"
fi

stop_status=0
"$RUSTC_WRAPPER" daemon stop || stop_status=$?

if [ -n "$pid" ]; then
  if [ "$stop_status" -ne 0 ] && kill -0 "$pid" 2>/dev/null; then
    echo "kache daemon stop failed (exit $stop_status) while pid $pid is still running" >&2
    exit 1
  fi
elif [ "$stop_status" -ne 0 ] && [ "$daemon_running" = "true" ]; then
  echo "kache daemon stop failed (exit $stop_status)" >&2
  exit 1
fi

max_polls="$(awk -v t="$timeout_seconds" -v p="$poll_interval" 'BEGIN { n = int((t / p) + 0.999999); if (n < 1) n = 1; print n }')"
polls=0
if [ -n "$pid" ]; then
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$polls" -ge "$max_polls" ]; then
      echo "kache cache writer (pid $pid) did not exit within ${timeout_seconds}s" >&2
      exit 1
    fi
    sleep "$poll_interval"
    polls=$((polls + 1))
  done
elif [ "$daemon_running" = "true" ]; then
  while "$RUSTC_WRAPPER" daemon status --json 2>/dev/null | grep -Eq '"daemon_running"[[:space:]]*:[[:space:]]*true'; do
    if [ "$polls" -ge "$max_polls" ]; then
      echo "kache cache writer did not stop within ${timeout_seconds}s" >&2
      exit 1
    fi
    sleep "$poll_interval"
    polls=$((polls + 1))
  done
fi
