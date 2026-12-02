import assert from "node:assert/strict";
import test from "node:test";
import {
  answerHarnessReleaseWatch,
  fetchLatestVersion,
  RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH,
  latestVersionFromBody,
  latestVersionUrl,
  watchHarnessReleases,
  watchHarnessReleasesBesidePostgres,
} from "../src/harness-release-watch.ts";

const recipe = { unix: { command: "x", args: ["update"] }, windows: null };
const npm = { id: "claude", management: { update: recipe, latest: { kind: "npm", package: "@anthropic-ai/claude-code" } } };
const pypi = { id: "vibe", management: { update: recipe, latest: { kind: "pypi", package: "mistral-vibe" } } };
const unpublished = { id: "cursor", management: { update: recipe } };
const unupdatable = { id: "amp", management: { update: { unix: null, windows: null } } };
/** A daemon the read names for a preset. */
const target = (presetId, owner = "owner") => ({ presetId, ownerUserId: owner, ownerEmail: `${owner}@example.test`,
  machineId: "machine", hostId: "host", daemonId: `daemon-${owner}` });

/** One pass over npm, PyPI and an unpublished preset; records each target read and command. */
async function watchAll(latest, found) {
  const asked = [];
  const commands = [];
  const result = await watchHarnessReleases({}, {
    presets: [npm, pypi, unpublished, unupdatable],
    latest,
    targets: async (releases) => { asked.push(releases); return found(releases); },
    issue: async (command) => { commands.push(command); return { command: { id: command.controlId } }; },
  });
  return { result, asked, commands };
}

test("registry reads use the official endpoints and accept only bounded version strings", () => {
  assert.equal(latestVersionUrl(npm.management.latest),
    "https://registry.npmjs.org/@anthropic-ai%2fclaude-code/latest");
  assert.equal(latestVersionUrl(pypi.management.latest), "https://pypi.org/pypi/mistral-vibe/json");
  assert.equal(latestVersionUrl({ kind: "npm", package: "../evil" }), undefined);
  assert.equal(latestVersionUrl({ kind: "npm", package: "Bad Name" }), undefined);
  assert.equal(latestVersionFromBody("npm", { version: "2.1.289" }), "2.1.289");
  assert.equal(latestVersionFromBody("pypi", { info: { version: "2.25.8" } }), "2.25.8");
  assert.equal(latestVersionFromBody("npm", { version: "1.0.0\n" }), undefined);
  assert.equal(latestVersionFromBody("npm", { version: 3 }), undefined);
  assert.equal(latestVersionFromBody("pypi", { version: "1.0.0" }), undefined);
});

test("a large registry document is read, but one past the bound is refused", async () => {
  const body = (size) => JSON.stringify({ readme: "x".repeat(size), version: "1.2.3" });
  const fetcher = (size) => async () => new Response(body(size));
  assert.equal(await fetchLatestVersion(npm.management.latest, fetcher(200 * 1024)), "1.2.3");
  assert.equal(await fetchLatestVersion(npm.management.latest, fetcher(2 * 1024 * 1024)), undefined);
  assert.equal(await fetchLatestVersion(npm.management.latest, async () => new Response("", { status: 503 })), undefined);
  assert.equal(await fetchLatestVersion(npm.management.latest, async () => { throw new Error("offline"); }), undefined);
});

test("an npm release with co-versioned optionalDependencies waits until all platform packages are published", async () => {
  const codex = { kind: "npm", package: "@openai/codex" };
  const manifest = JSON.stringify({
    name: "@openai/codex",
    version: "0.173.0",
    optionalDependencies: {
      "@openai/codex-linux-x64": "npm:@openai/codex@0.173.0-linux-x64",
      "@openai/codex-darwin-arm64": "npm:@openai/codex@0.173.0-darwin-arm64",
      // Non-co-versioned third-party dependency is not checked.
      "@esbuild/linux-x64": "0.28.2",
    },
  });
  const checked = [];
  let linuxPublished = false;
  const fetcher = async (url, init) => {
    if (init?.method === "HEAD") {
      checked.push(url);
      if (url.endsWith("/0.173.0-linux-x64")) return new Response("", { status: linuxPublished ? 200 : 404 });
      if (url.endsWith("/0.173.0-darwin-arm64")) return new Response("", { status: 200 });
      return new Response("", { status: 404 });
    }
    return new Response(manifest, { status: 200 });
  };
  assert.equal(await fetchLatestVersion(codex, fetcher), undefined,
    "wrapper published before its linux-x64 platform binary must not be reported ready");
  assert.deepEqual(checked.sort(), [
    "https://registry.npmjs.org/@openai%2fcodex/0.173.0-darwin-arm64",
    "https://registry.npmjs.org/@openai%2fcodex/0.173.0-linux-x64",
  ]);
  linuxPublished = true;
  assert.equal(await fetchLatestVersion(codex, fetcher), "0.173.0");
});

test("each daemon without the latest version installed is told the preset, never a version", async () => {
  const { result, asked, commands } = await watchAll(
    async (latest) => latest.kind === "npm" ? "2.1.289" : undefined, () => [target("claude")]);
  assert.deepEqual(result, { issued: 1 });
  assert.deepEqual(asked, [[{ presetId: "claude", version: "2.1.289" }, { presetId: "cursor" }]],
    "an unreadable registry tells nobody; a preset without a registry is read without a version; " +
    "one without an update recipe is never read");
  assert.equal(commands[0].commandType, "harness_action");
  assert.equal(commands[0].principal.id, "owner");
  assert.deepEqual(Object.keys(commands[0].payload).sort(), ["action", "presetId", "requestId", "type"]);
  assert.equal(commands[0].payload.action, "release");
  assert.equal(commands[0].payload.presetId, "claude");
  assert.equal(commands[0].controlId, commands[0].payload.requestId);
});

test("one refused notice does not stop the others", async () => {
  let calls = 0;
  const result = await watchHarnessReleases({}, {
    presets: [npm],
    latest: async () => "2.1.289",
    targets: async () => ["a", "b"].map(owner => target("claude", owner)),
    issue: async () => {
      calls++;
      if (calls === 1) throw new Error("authority unavailable");
      return {};
    },
  });
  assert.deepEqual(result, { issued: 1 });
});

test("every preset with a published version is read in one pass, each target told its own preset", async () => {
  const { result, asked, commands } = await watchAll(
    async (latest) => latest.kind === "npm" ? "2.1.289" : "2.25.8",
    (releases) => releases.map(({ presetId }) => target(presetId)));
  assert.deepEqual(result, { issued: 3 });
  assert.deepEqual(asked, [[{ presetId: "claude", version: "2.1.289" }, { presetId: "vibe", version: "2.25.8" },
    { presetId: "cursor" }]]);
  assert.deepEqual(commands.map(command => command.payload.presetId), ["claude", "vibe", "cursor"]);
});

test("a pass with no readable registry reads no targets", async () => {
  let read = false;
  const result = await watchHarnessReleases({}, {
    presets: [npm, pypi],
    latest: async () => undefined,
    targets: async () => { read = true; return []; },
  });
  assert.deepEqual(result, { issued: 0 });
  assert.equal(read, false);
});

/** A Runtime namespace that records which cell, at which location, received each request. */
function runtimeNamespace(answer) {
  const calls = [];
  return {
    calls,
    idFromName: (name) => ({ name }),
    get: (id, options) => ({
      fetch: async (request) => {
        calls.push({ name: id.name, locationHint: options?.locationHint, method: request.method,
          path: new URL(request.url).pathname });
        return answer(request);
      },
    }),
  };
}

test("the cron runs the pass in the Runtime cell beside PostgreSQL, not at its own location", async () => {
  const runtime = runtimeNamespace(() => Response.json({ issued: 3 }));
  const result = await watchHarnessReleasesBesidePostgres({
    RELAY_RUNTIME: runtime, XMATRIX_RUNTIME_LOCATION_HINT: "apac" });
  assert.deepEqual(result, { issued: 3 });
  assert.deepEqual(runtime.calls, [{ name: "cell-0@apac", locationHint: "apac", method: "POST",
    path: RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH }]);
});

test("a database outage in the cell is answered as retryable; a defect still fails the pass", async () => {
  const outage = Object.assign(new Error("Connection terminated unexpectedly"), { code: "ECONNRESET" });
  const answered = await answerHarnessReleaseWatch({}, async () => { throw outage; });
  assert.equal(answered.status, 503);
  const body = await answered.json();
  assert.equal(body.retryable, true);
  const runtime = runtimeNamespace(() => Response.json(body, { status: 503 }));
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ RELAY_RUNTIME: runtime }), { issued: 0 });

  const defect = new TypeError("target.presetId is undefined");
  await assert.rejects(answerHarnessReleaseWatch({}, async () => { throw defect; }), (error) => error === defect);
  const refused = runtimeNamespace(() => Response.json({ error: "Not found" }, { status: 404 }));
  await assert.rejects(watchHarnessReleasesBesidePostgres({ RELAY_RUNTIME: refused }),
    (error) => /answered 404: Not found/u.test(error.cause?.message));
});

test("a cell still on the previous release is waited out; a missing route on this release fails the pass", async () => {
  const deployed = { CF_VERSION_METADATA: { id: "new-version" } };
  const previous = runtimeNamespace(() => Response.json({ error: "Not found", workerVersion: "old-version" },
    { status: 404 }));
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ ...deployed, RELAY_RUNTIME: previous }), { issued: 0 });

  const same = runtimeNamespace(() => Response.json({ error: "Not found", workerVersion: "new-version" },
    { status: 404 }));
  await assert.rejects(watchHarnessReleasesBesidePostgres({ ...deployed, RELAY_RUNTIME: same }),
    (error) => /answered 404: Not found/u.test(error.cause?.message));
});

test("the Runtime cell's 404 names the release it runs", async () => {
  const { RelayRuntimeLive } = await import("../src/relay-runtime.ts");
  const runtime = Object.create(RelayRuntimeLive.prototype);
  Object.assign(runtime, { env: { CF_VERSION_METADATA: { id: "cell-version" } }, ctx: { waitUntil() {} } });
  const response = await runtime.fetch(new Request("https://relay-runtime/internal/no-such-route", { method: "POST" }));
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Not found", workerVersion: "cell-version" });
});

test("the Runtime cell runs the release pass on its own database bindings", async () => {
  const { RelayRuntimeLive } = await import("../src/relay-runtime.ts");
  const runtime = Object.create(RelayRuntimeLive.prototype);
  Object.assign(runtime, { env: {}, ctx: { waitUntil() {} } });
  // The route reaches the pass, which opens the cell's own Machine database first.
  await assert.rejects(runtime.fetch(new Request(`https://relay-runtime${RELAY_RUNTIME_HARNESS_RELEASE_WATCH_PATH}`,
    { method: "POST" })), /PostgreSQL Machine bindings are unavailable/u);
});

// Sentry can retain only the caller's capture stack after a cell reset. These
// owner-boundary tests protect evidence of receiver progress and safe recovery;
// scheduled-task-failure.test.mjs already owns the Sentry envelope contract.
function observedWatchEnv(points) {
  return { RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true", CF_VERSION_METADATA: { id: "test-version" },
    RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: point => points.push(point) } };
}

test("a lost response distinguishes a completed receiver from a failed caller, then re-reads targets", async () => {
  const points = [];
  const env = observedWatchEnv(points);
  let issued = 0;
  let reads = 0;
  let loseResponse = true;
  const reset = Object.assign(new Error("storage reset"), { retryable: true });
  const runtime = runtimeNamespace(async () => {
    const response = await answerHarnessReleaseWatch(env, cellEnv => watchHarnessReleases(cellEnv, {
      presets: [npm], latest: async () => "2.1.289",
      targets: async () => { reads++; return issued ? [] : [target("claude", "private-owner")]; },
      issue: async () => { issued++; },
    }));
    if (loseResponse) { loseResponse = false; throw reset; }
    return response;
  });
  await assert.rejects(watchHarnessReleasesBesidePostgres({ ...env, RELAY_RUNTIME: runtime }),
    error => error.cause === reset);
  assert.equal(runtime.calls.length, 1, "a potentially committed pass is never immediately replayed");
  assert.deepEqual(await watchHarnessReleasesBesidePostgres({ ...env, RELAY_RUNTIME: runtime }), { issued: 0 });
  assert.equal(reads, 2, "the next scheduled pass reads current authority again");
  assert.equal(issued, 1);
  assert.deepEqual(points.filter(point => ["completed", "failed"].includes(point.blobs[1]))
    .map(point => [point.blobs[0], point.blobs[1], point.doubles[1]]), [
    ["runtime", "completed", 1], ["cron", "failed", 0],
    ["runtime", "completed", 0], ["cron", "completed", 0],
  ]);
  assert.ok(points.some(point => point.blobs[1] === "target_read"));
  assert.ok(points.every(point => point.indexes[0] === "harness_release_watch_v1" &&
    point.blobs[2] === "test-version" && Number.isFinite(point.doubles[0]) && point.doubles[0] >= 0));
  assert.doesNotMatch(JSON.stringify(points), /private-owner|2\.1\.289|storage reset/);
});

test("receiver read failures retain progress and deferral, and broken telemetry preserves defects", async () => {
  const points = [];
  const env = observedWatchEnv(points);
  const outage = Object.assign(new Error("Connection terminated unexpectedly"), { code: "ECONNRESET" });
  const response = await answerHarnessReleaseWatch(env, cellEnv => watchHarnessReleases(cellEnv, {
    presets: [npm], latest: async () => "2.1.289", targets: async () => { throw outage; },
  }));
  assert.equal(response.status, 503);
  assert.deepEqual(points.map(point => point.blobs.slice(0, 2)), [
    ["runtime", "started"], ["runtime", "registry_read"], ["runtime", "target_read"],
    ["runtime", "close"], ["runtime", "deferred"],
  ]);
  const defect = new TypeError("original failure");
  env.RELAY_AUTHORITY_OBSERVABILITY_AE.writeDataPoint = () => { throw new Error("telemetry unavailable"); };
  await assert.rejects(answerHarnessReleaseWatch(env, async () => { throw defect; }), error => error === defect);
});
