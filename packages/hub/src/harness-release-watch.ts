import { AGENT_PRESETS, readBoundedStream, type AgentPreset } from "@xmatrix/protocol";
import { readHarnessReleaseTargets, type AuthorityDatabaseSession, type HarnessRelease,
  type HarnessReleaseTarget } from "@xmatrix/db";
import { postgresAuthorityDatabase } from "./postgres-authority-http";
import { machineDaemonCommand } from "./machines";
import { relayRuntimeSingleCell } from "./relay-authority-locator";
import { failureResponse, transientFailure } from "./error-contract";
import { analyticsWorkerVersion } from "./analytics-sampling";
import { HarnessReleaseWatchFailure, type HarnessReleaseWatchEvidence } from "./harness-release-watch-failure";
import { observeHarnessWatch, type HarnessWatchObservationEnv } from "./harness-release-watch-observation";
import type { Env } from "./types";

/** The Runtime cell route that runs one release pass beside PostgreSQL. */
export const RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH = "/internal/product-control/harness-release-watch";

const FETCH_TIMEOUT_MS = 5_000;
/** npm `latest` documents carry the readme and PyPI JSON lists every release. */
const MAX_BODY_BYTES = 1024 * 1024;
/** Co-versioned platform packages verified before a newly published npm release is pushed. */
const MAX_OPTIONAL_DEP_CHECKS = 24;
const VERSION = /^[A-Za-z0-9.+-]{1,128}$/u;
/** An npm (optionally scoped) or PyPI name; never a path segment like `..`. */
const PACKAGE = /^(?=.{1,214}$)(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u;

type Latest = NonNullable<NonNullable<AgentPreset["management"]>["latest"]>;

/** Latest npm version per package whose co-versioned optionalDependencies already answered 200. */
const verifiedOptionalDepReleases = new Map<string, string>();

export function latestVersionUrl(latest: Latest): string | undefined {
  if (!PACKAGE.test(latest.package)) return undefined;
  return latest.kind === "npm"
    ? `https://registry.npmjs.org/${latest.package.replaceAll("/", "%2f")}/latest`
    : `https://pypi.org/pypi/${latest.package}/json`;
}

export function latestVersionFromBody(kind: Latest["kind"], body: unknown): string | undefined {
  const record = body && typeof body === "object" ? body as Record<string, unknown> : undefined;
  const info = record?.info && typeof record.info === "object" ? record.info as Record<string, unknown> : undefined;
  const version = kind === "npm" ? record?.version : info?.version;
  return typeof version === "string" && VERSION.test(version) ? version : undefined;
}

function parseNpmOptionalDepSpec(name: string, spec: string): { pkg: string; version: string } | undefined {
  if (spec.startsWith("npm:")) {
    const rest = spec.slice(4);
    const at = rest.lastIndexOf("@");
    if (at <= 0) return undefined;
    const pkg = rest.slice(0, at);
    const version = rest.slice(at + 1);
    return PACKAGE.test(pkg) && VERSION.test(version) ? { pkg, version } : undefined;
  }
  return PACKAGE.test(name) && VERSION.test(spec) ? { pkg: name, version: spec } : undefined;
}

function npmOptionalDependencyUrls(body: unknown, version: string): string[] {
  const record = body && typeof body === "object" ? body as Record<string, unknown> : undefined;
  const optional = record?.optionalDependencies && typeof record.optionalDependencies === "object"
    ? record.optionalDependencies as Record<string, unknown> : undefined;
  if (!optional) return [];
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const [name, spec] of Object.entries(optional)) {
    if (typeof spec !== "string") continue;
    const dep = parseNpmOptionalDepSpec(name, spec);
    if (!dep || (dep.version !== version && !dep.version.startsWith(`${version}-`))) continue;
    const url = `https://registry.npmjs.org/${dep.pkg.replaceAll("/", "%2f")}/${encodeURIComponent(dep.version)}`;
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
      if (urls.length >= MAX_OPTIONAL_DEP_CHECKS) break;
    }
  }
  return urls;
}

async function npmOptionalDepsPublished(urls: readonly string[], fetcher: typeof fetch): Promise<boolean> {
  if (urls.length === 0) return true;
  const results = await Promise.all(urls.map(async (url) => {
    try {
      const response = await fetcher(url, { method: "HEAD", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      return response.ok;
    } catch {
      return false;
    }
  }));
  return results.every(Boolean);
}

/** The registry's current latest version once its co-versioned npm platform packages are published; any failure is `undefined`. */
export async function fetchLatestVersion(latest: Latest, fetcher: typeof fetch = fetch): Promise<string | undefined> {
  const url = latestVersionUrl(latest);
  if (!url) return undefined;
  try {
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const response = await fetcher(url, { headers: { accept: "application/json" },
      signal });
    if (!response.ok || !response.body) return undefined;
    const bytes = await readBoundedStream(response.body, MAX_BODY_BYTES, () => new Error("Registry response is too large"), signal);
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    const version = latestVersionFromBody(latest.kind, body);
    if (!version) return undefined;
    if (latest.kind === "npm") {
      const useCache = fetcher === fetch;
      if (!useCache || verifiedOptionalDepReleases.get(latest.package) !== version) {
        const optionalUrls = npmOptionalDependencyUrls(body, version);
        if (!(await npmOptionalDepsPublished(optionalUrls, fetcher))) return undefined;
        if (useCache && optionalUrls.length > 0) verifiedOptionalDepReleases.set(latest.package, version);
      }
    }
    return version;
  } catch {
    return undefined;
  }
}

export interface HarnessReleaseWatchDependencies {
  presets?: readonly AgentPreset[];
  latest?: (latest: Latest) => Promise<string | undefined>;
  targets?: (releases: HarnessRelease[]) => Promise<HarnessReleaseTarget[]>;
  /** Issues one daemon command; the Machine repository by default. */
  issue?: (command: Record<string, unknown>) => Promise<unknown>;
}

/**
 * Automatic updates converge on state, not on an event. Official registries
 * publish no push feed, so the Hub reads each preset's registry once a minute
 * and tells every daemon whose inventory shows the switch on and an installed
 * version other than the latest, again on later passes until it is installed.
 * A preset with an update recipe but no registry is told daily, and its own
 * update command decides. A `release` command names the preset alone: the
 * daemon reads the registry itself and runs the update when it may.
 */
export async function watchHarnessReleases(env: Env, dependencies: HarnessReleaseWatchDependencies = {}):
  Promise<{ issued: number }> {
  const started = Date.now();
  const database: AuthorityDatabaseSession | undefined = dependencies.targets ? undefined
    : postgresAuthorityDatabase(env, "Machine", "xmatrix-hub-harness-release").openSession();
  const targets = dependencies.targets ?? (releases => readHarnessReleaseTargets(database!,
    { requestId: `harness-release:${crypto.randomUUID()}`, releases }));
  const latestOf = dependencies.latest ?? (latest => fetchLatestVersion(latest));
  let issued = 0;
  try {
    const presets = dependencies.presets ?? AGENT_PRESETS;
    const watched = presets.flatMap(preset => preset.management?.latest ? [{ preset, latest: preset.management.latest }] : []);
    observeHarnessWatch(env, "runtime", "registry_read", started);
    const versions = await Promise.all(watched.map(({ latest }) => latestOf(latest)));
    const releases: HarnessRelease[] = [
      ...watched.flatMap(({ preset }, index) => {
        const version = versions[index];
        return version ? [{ presetId: preset.id, version }] : [];
      }),
      ...presets.filter(preset => preset.management && !preset.management.latest &&
        (preset.management.update.unix || preset.management.update.windows)).map(preset => ({ presetId: preset.id })),
    ];
    if (releases.length === 0) return { issued };
    observeHarnessWatch(env, "runtime", "target_read", started);
    const found = await targets(releases);
    observeHarnessWatch(env, "runtime", "notice_issue", started);
    for (const target of found) {
      const requestId = `harness:${crypto.randomUUID()}`;
      try {
        await (dependencies.issue ?? (command => machineDaemonCommand(env, command)))({
          ownerUserId: target.ownerUserId, ownerEmail: target.ownerEmail, machineId: target.machineId,
          hostId: target.hostId, daemonId: target.daemonId,
          commandId: `issue:${requestId}`, action: "issue", controlId: requestId, commandType: "harness_action",
          principal: { kind: "user", id: target.ownerUserId },
          payload: { type: "machine_harness_action", requestId, presetId: target.presetId, action: "release" },
        });
        issued++;
      } catch (error) {
        // An untold daemon stays a target and is told on a later pass.
        console.warn("Harness release notice failed", { error: error instanceof Error ? error.message : String(error) });
      }
    }
  } finally {
    observeHarnessWatch(env, "runtime", "close", started, issued);
    await database?.close();
  }
  return { issued };
}

/**
 * A cron trigger is not placed: it runs wherever Cloudflare starts it, about
 * 250 ms from PostgreSQL per round trip, while the Worker's requests run beside
 * it. A release notice is an `issue` that holds the Machine's control lock for
 * its ten round trips, so issued from there it held the lock for 2-3.5 s and
 * the daemon's own claim or renew behind it failed with `lock_timeout`
 * (XMATRIX-HUB-7K). The pass runs in a Runtime cell, which is created next to
 * the database, so each notice holds the lock for milliseconds.
 */
export async function watchHarnessReleasesBesidePostgres(
  env: Pick<Env, "RELAY_RUNTIME" | "XMATRIX_RUNTIME_LOCATION_HINT"> & HarnessWatchObservationEnv,
): Promise<{ issued: number }> {
  const started = Date.now();
  observeHarnessWatch(env, "cron", "started", started);
  let phase: HarnessReleaseWatchEvidence["phase"] = "runtime_fetch";
  let responseStatus = 0;
  try {
    const response = await relayRuntimeSingleCell(env).fetch(new Request(
      `https://relay-runtime${RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH}`, { method: "POST" }));
    responseStatus = response.status;
    phase = "response_body";
    const body = await response.json<Record<string, unknown>>();
    phase = "response_contract";
    if (response.ok && typeof body.issued === "number") {
      observeHarnessWatch(env, "cron", "completed", started, body.issued);
      return { issued: body.issued };
    }
    // The cell already logged an outage; a defect it threw rejects the fetch instead.
    if (body.retryable === true) {
      observeHarnessWatch(env, "cron", "deferred", started);
      return { issued: 0 };
    }
    // A deploy reaches this Worker before the cell restarts on it, and a cell
    // still on an earlier release has no such route (XMATRIX-HUB-7M). Its 404
    // names that release, so only a rollout in progress waits for the next pass;
    // a missing route on this same release is still a defect.
    if (response.status === 404 && typeof body.workerVersion === "string" &&
        body.workerVersion !== analyticsWorkerVersion(env)) {
      console.warn("Harness release watch reached a Runtime cell on another release", {
        cellVersion: body.workerVersion, workerVersion: analyticsWorkerVersion(env) });
      observeHarnessWatch(env, "cron", "deferred", started);
      return { issued: 0 };
    }
    throw new Error(`Harness release watch answered ${response.status}: ${String(body.error ?? "no error")}`);
  } catch (error) {
    observeHarnessWatch(env, "cron", "failed", started);
    // Commands may already have committed. Never replay the whole pass just
    // because the response was lost; the next scheduled pass re-reads targets.
    throw new HarnessReleaseWatchFailure(error, phase, started, responseStatus);
  }
}

/** The Runtime cell's side: one pass, with an outage answered as retryable rather than thrown. */
export async function answerHarnessReleaseWatch(
  env: Env,
  watch: (env: Env) => Promise<{ issued: number }> = watchHarnessReleases,
): Promise<Response> {
  const started = Date.now();
  observeHarnessWatch(env, "runtime", "started", started);
  try {
    const result = await watch(env);
    const response = Response.json(result, { headers: { "cache-control": "no-store" } });
    observeHarnessWatch(env, "runtime", "completed", started, result.issued);
    return response;
  } catch (error) {
    const failure = transientFailure(error, () => ({ operation: "HarnessReleaseWatch.runtime" }));
    observeHarnessWatch(env, "runtime", failure ? "deferred" : "failed", started);
    if (failure) return failureResponse(failure, { "cache-control": "no-store" });
    throw error;
  }
}
