import { execFile, execFileSync } from "node:child_process";
import { setTimeout as sleepAsync } from "node:timers/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DEFAULT_ATTEMPTS = 5;
const DEFAULT_DELAY_MS = 2_000;
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_BUFFER = 1 << 26;

// Recognized transient network, DNS, TLS, timeout, and GitHub 408/429/5xx
// transport errors on remote Git operations (`ls-remote`, `fetch`, `push`).
// Auth/permission failures, missing refs/repos, syntax errors, and CAS lease
// rejections must never match and always fail closed immediately.
const TRANSIENT_GIT_REMOTE_PATTERN = new RegExp(
  [
    "Failed to connect to\\b",
    "Couldn't connect to server\\b",
    "Could not resolve host\\b",
    "Temporary failure in name resolution\\b",
    "Connection timed out\\b",
    "Operation timed out\\b",
    "Connection reset by peer\\b",
    "Connection refused\\b",
    "Network is unreachable\\b",
    "Empty reply from server\\b",
    "(?:Recv|Send) failure\\b",
    "SSL_ERROR_SYSCALL\\b",
    "SSL connection timeout\\b",
    "OpenSSL SSL_(?:connect|read)\\b",
    "GnuTLS recv error\\b",
    "HTTP\\/2 stream \\d+ was not closed cleanly\\b",
    "RPC failed;\\s*(?:curl\\s+(?:5|6|7|16|18|28|35|52|55|56|92)\\b|HTTP\\s+(?:408|429|500|502|503|504)\\b)",
    "The requested URL returned error:\\s*(?:408|429|500|502|503|504)\\b",
    "remote end hung up unexpectedly\\b",
    "early EOF\\b",
    "unexpected disconnect while reading sideband packet\\b",
    "internal server error\\b",
  ].join("|"),
  "iu",
);

const GIT_LEASE_CONFLICT_PATTERN =
  /\b(?:stale info|fetch first|non-fast-forward|failed to push some refs|cannot lock ref)\b|\[rejected\]/iu;

function errorDiagnosticText(error) {
  if (!error) return "";
  const parts = [];
  for (const field of [error.stderr, error.stdout, error.message]) {
    if (typeof field === "string" && field) parts.push(field);
    else if (Buffer.isBuffer(field) && field.length > 0) parts.push(field.toString("utf8"));
  }
  return parts.join("\n");
}

/** Concise one-line diagnostic extracted from a failed Git subprocess error. */
export function formatGitErrorSummary(error) {
  const text = errorDiagnosticText(error).trim();
  if (!text) return String(error);
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  return lines.find((line) => line.startsWith("fatal:") || line.startsWith("error:")) ?? lines[0] ?? String(error);
}

/** True only when a Git remote transport failure is a recognized transient error. */
export function isTransientGitRemoteError(error) {
  if (!error) return false;
  if (error.code === "ETIMEDOUT" || (error.killed === true && error.signal === "SIGTERM")) return true;
  return TRANSIENT_GIT_REMOTE_PATTERN.test(errorDiagnosticText(error));
}

/** True when a Git push failed due to a CAS lease or non-fast-forward ref conflict. */
export function isGitLeaseConflictError(error) {
  if (!error || isTransientGitRemoteError(error)) return false;
  return GIT_LEASE_CONFLICT_PATTERN.test(errorDiagnosticText(error));
}

function sleepSync(ms) {
  const waitMs = Math.max(0, Math.trunc(ms));
  if (waitMs === 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
}

function retryWaitMs(args, error, attempt, attempts, delayMs, log) {
  if (attempt >= attempts || !isTransientGitRemoteError(error)) return null;
  const waitMs = delayMs * attempt;
  const subcommand = args[0] ?? "remote";
  log(`Transient git ${subcommand} failure (attempt ${attempt}/${attempts}); retrying in ${waitMs}ms: ${formatGitErrorSummary(error)}`);
  return waitMs;
}

function resolveRemoteConfig(options = {}, defaults = {}) {
  const {
    cwd,
    env,
    maxBuffer = DEFAULT_MAX_BUFFER,
    timeout = DEFAULT_TIMEOUT_MS,
    attempts = DEFAULT_ATTEMPTS,
    delayMs = DEFAULT_DELAY_MS,
    run = defaults.run,
    sleep = defaults.sleep,
    log = (line) => console.error(line),
  } = options;
  return {
    maxAttempts: Math.max(1, attempts),
    delayMs,
    run,
    sleep,
    log,
    execOpts: {
      cwd,
      env,
      encoding: "utf8",
      maxBuffer,
      timeout,
      windowsHide: true,
      ...defaults.extraExecOpts,
    },
  };
}

/**
 * Bounded async remote Git execution (`ls-remote`, `fetch`, `push`).
 * Retries recognized transient transport errors with linear backoff;
 * auth, ref, syntax, and CAS lease errors fail closed without retrying.
 */
export async function gitRemote(args, options = {}) {
  const cfg = resolveRemoteConfig(options, { run: execFileAsync, sleep: sleepAsync });
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await cfg.run("git", args, cfg.execOpts);
      return typeof result === "string" ? result : (result?.stdout ?? "");
    } catch (error) {
      const waitMs = retryWaitMs(args, error, attempt, cfg.maxAttempts, cfg.delayMs, cfg.log);
      if (waitMs === null) throw error;
      await cfg.sleep(waitMs);
    }
  }
}

/**
 * Bounded synchronous remote Git execution for sync callers (e.g. `remoteCommits`).
 * Applies the same transient-error classification and fail-closed boundary as `gitRemote`.
 */
export function gitRemoteSync(args, options = {}) {
  const cfg = resolveRemoteConfig(options, {
    run: execFileSync,
    sleep: sleepSync,
    extraExecOpts: {
      stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      input: options.input,
      encoding: options.encoding ?? "utf8",
    },
  });
  for (let attempt = 1; ; attempt += 1) {
    try {
      return cfg.run("git", args, cfg.execOpts);
    } catch (error) {
      const waitMs = retryWaitMs(args, error, attempt, cfg.maxAttempts, cfg.delayMs, cfg.log);
      if (waitMs === null) throw error;
      cfg.sleep(waitMs);
    }
  }
}
