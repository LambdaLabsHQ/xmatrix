import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stopScript = path.join(rootDir, ".github/scripts/stop-kache-daemon.sh");
const resetScript = path.join(rootDir, ".github/scripts/reset-kache-store.sh");
const isWindows = process.platform === "win32";

function runBash(scriptPath, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", [scriptPath], { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function makeFixture(t, wrapperBody) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stop-kache-daemon-"));
  const cacheDir = path.join(dir, "kache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const wrapper = path.join(dir, "fake-kache.sh");
  fs.writeFileSync(wrapper, `#!/usr/bin/env bash\nset -euo pipefail\n${wrapperBody}\n`, { mode: 0o755 });
  const children = [];
  t.after(() => {
    for (const child of children) {
      try {
        process.kill(child.pid, "SIGKILL");
      } catch {
        // Already exited.
      }
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { dir, cacheDir, wrapper, children };
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function runWithLiveDaemon(t, { scriptPath = stopScript, wrapperBody, timeoutSeconds = "5", setup, extraEnv = {} }) {
  const fixture = makeFixture(t, wrapperBody);
  const sleeper = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60_000)"], { stdio: "ignore" });
  fixture.children.push(sleeper);
  fs.writeFileSync(
    path.join(fixture.cacheDir, "daemon.state.json"),
    JSON.stringify({ pid: sleeper.pid, socket: path.join(fixture.cacheDir, "daemon.sock") }),
  );
  if (setup) setup(fixture);
  const result = await runBash(scriptPath, {
    ...process.env,
    RUSTC_WRAPPER: fixture.wrapper,
    KACHE_CACHE_DIR: fixture.cacheDir,
    KACHE_DAEMON_STOP_TIMEOUT_SECONDS: timeoutSeconds,
    KACHE_DAEMON_STOP_POLL_INTERVAL_SECONDS: "0.05",
    TARGET_PID: String(sleeper.pid),
    ...extraEnv,
  });
  return { ...fixture, sleeper, result };
}

test("stop-kache-daemon waits until the recorded daemon PID actually exits", { skip: isWindows }, async (t) => {
  let logFile = "";
  const { sleeper, result } = await runWithLiveDaemon(t, {
    wrapperBody: [
      'printf "%s\\n" "$*" >> "$KACHE_CACHE_DIR/calls.log"',
      'if [ "$1" = "daemon" ] && [ "$2" = "stop" ]; then',
      '  (sleep 0.15; kill "$TARGET_PID" 2>/dev/null || true) &',
      "fi",
    ].join("\n"),
    setup: ({ cacheDir }) => {
      logFile = path.join(cacheDir, "calls.log");
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(logFile, "utf8").trim(), "daemon stop");
  assert.equal(isAlive(sleeper.pid), false, "daemon process must have exited before returning");
});

test("stop-kache-daemon fails closed when the daemon stays alive past the timeout", { skip: isWindows }, async (t) => {
  const { sleeper, result } = await runWithLiveDaemon(t, { wrapperBody: "exit 0", timeoutSeconds: "1" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(`pid ${sleeper.pid}.*within 1s`, "u"));
});

test("stop-kache-daemon fails when daemon stop errors while the writer is still running", { skip: isWindows }, async (t) => {
  const { sleeper, result } = await runWithLiveDaemon(t, { wrapperBody: "exit 7", timeoutSeconds: "2" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, new RegExp(`exit 7.*pid ${sleeper.pid}`, "u"));
});

test("stop-kache-daemon succeeds cleanly when no state file or wrapper is present", { skip: isWindows }, async (t) => {
  const { cacheDir, wrapper } = makeFixture(t, "exit 9");

  const noState = await runBash(stopScript, {
    ...process.env,
    RUSTC_WRAPPER: wrapper,
    KACHE_CACHE_DIR: cacheDir,
  });
  assert.equal(noState.status, 0, noState.stderr);

  const envWithoutWrapper = { ...process.env, KACHE_CACHE_DIR: cacheDir };
  delete envWithoutWrapper.RUSTC_WRAPPER;
  const noWrapper = await runBash(stopScript, envWithoutWrapper);
  assert.equal(noWrapper.status, 0, noWrapper.stderr);
});

test("reset-kache-store stops the active daemon before recreating the cache directory", { skip: isWindows }, async (t) => {
  const { cacheDir, sleeper, result } = await runWithLiveDaemon(t, {
    scriptPath: resetScript,
    wrapperBody: 'kill "$TARGET_PID" 2>/dev/null || true',
    setup: ({ cacheDir: dir }) => {
      fs.mkdirSync(path.join(dir, "store"), { recursive: true });
      fs.writeFileSync(path.join(dir, "store", "stale.blob"), "old");
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(isAlive(sleeper.pid), false);
  assert.deepEqual(fs.readdirSync(cacheDir), []);
});

test("stop-kache-daemon stops kache v2+ daemons via daemon status --json and IPC d.state.json", { skip: isWindows }, async (t) => {
  let ipcDir = "";
  let logFile = "";
  const fixture = makeFixture(
    t,
    [
      'printf "%s\\n" "$*" >> "$KACHE_CACHE_DIR/calls.log"',
      'if [ "$1" = "daemon" ] && [ "$2" = "status" ]; then',
      '  if kill -0 "$TARGET_PID" 2>/dev/null; then',
      '    printf \'{"daemon_running":true,"socket":"%s/d.sock"}\\n\' "$IPC_DIR"',
      "  else",
      '    printf \'{"daemon_running":false,"socket":"%s/d.sock"}\\n\' "$IPC_DIR"',
      "  fi",
      "  exit 0",
      "fi",
      'if [ "$1" = "daemon" ] && [ "$2" = "stop" ]; then',
      '  (sleep 0.15; kill "$TARGET_PID" 2>/dev/null || true) &',
      "  exit 0",
      "fi",
    ].join("\n"),
  );
  const sleeper = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60_000)"], { stdio: "ignore" });
  fixture.children.push(sleeper);
  ipcDir = path.join(fixture.dir, "ipc");
  fs.mkdirSync(ipcDir, { recursive: true });
  fs.writeFileSync(path.join(ipcDir, "d.state.json"), JSON.stringify({ pid: sleeper.pid }));
  logFile = path.join(fixture.cacheDir, "calls.log");

  const result = await runBash(stopScript, {
    ...process.env,
    RUSTC_WRAPPER: fixture.wrapper,
    KACHE_CACHE_DIR: fixture.cacheDir,
    KACHE_DAEMON_STOP_TIMEOUT_SECONDS: "5",
    KACHE_DAEMON_STOP_POLL_INTERVAL_SECONDS: "0.05",
    TARGET_PID: String(sleeper.pid),
    IPC_DIR: ipcDir,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(fs.readFileSync(logFile, "utf8").trim().split("\n"), [
    "daemon status --json",
    "daemon stop",
  ]);
  assert.equal(isAlive(sleeper.pid), false, "kache v2+ daemon process must exit before returning");
});

test("stop-kache-daemon skips stopping when kache v2+ daemon status reports not running", { skip: isWindows }, async (t) => {
  const fixture = makeFixture(
    t,
    [
      'printf "%s\\n" "$*" >> "$KACHE_CACHE_DIR/calls.log"',
      'if [ "$1" = "daemon" ] && [ "$2" = "status" ]; then',
      '  printf \'{"daemon_running":false}\\n\'',
      "  exit 0",
      "fi",
      "exit 9",
    ].join("\n"),
  );

  const result = await runBash(stopScript, {
    ...process.env,
    RUSTC_WRAPPER: fixture.wrapper,
    KACHE_CACHE_DIR: fixture.cacheDir,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(fixture.cacheDir, "calls.log"), "utf8").trim(), "daemon status --json");
});
