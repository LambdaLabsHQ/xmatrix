import { createServer } from "node:net";
import { Readable } from "node:stream";
import { parse } from "yaml";
import { assert, path, readRepoFile, test, withTempDir } from "./script-test-fixture.mjs";
import { resolveTestPostgresTools } from "./test-postgres-tools.mjs";
import { browserTraceMode, browserWorkerCount } from "../apps/web/e2e/runtime-policy.mjs";
import { expandWorkflowAnchors, workflowSourceForJobs } from "./workflow-source.mjs";
import { parseWranglerJsonValue } from "./wrangler-d1-readback.mjs";
import { dedicatedMachine } from "./ci-machine.mjs";
import { rustTestThreadCount } from "./rust-test-threads.mjs";
import { assessConnectionReport, connectionReport, formatConnectionReport, summarizePoolWaiting } from "./postgres-connection-report.mjs";
import { hubLiveKey, waitForHubLiveSignal } from "./hub-live-signal.mjs";
import { fetchRustDependencies } from "./ci-cargo-fetch.mjs";
import { playwrightPortIsFree, preferredPlaywrightPort } from "./ci-playwright-port.mjs";
import { leasePort, portLeaseDir } from "./ci-port-lease.mjs";
import { downloadPlaywrightPackages, installHostedWebKitDeps, parseMissingPackages, playwrightLinuxLibraryPath } from "./playwright-linux-deps.mjs";
import { androidSdkCandidates, androidToolchainEnv, javaHomeCandidates } from "./ci-android-toolchain.mjs";
import { extractChannelsFromPayload, hasBetaQaSecrets, redactConnectTokens, redactSecrets, redactSetupIntentPayload, renderBetaWalkthroughSummary, resolveChannelPathFromCatalog, shouldRunForProductionReleaseTitle } from "./beta-ui-walkthrough.mjs";
import { buildCleanSandboxEnv, detectChangedPresetsFromJson, loadRealPresets, renderMatrixMarkdown, shardList } from "./harness-matrix.mjs";
import os from "node:os";

test("test-postgres-tools resolves distro bindir, rejects invalid explicit bin, and rejects mixed majors", () => {
  const tools = resolveTestPostgresTools({
    env: {},
    probe: (cmd) => cmd === "pg_config"
      ? { status: 0, stdout: "/usr/lib/postgresql/17/bin\n" }
      : cmd.startsWith("/usr/lib/postgresql/17/bin/") ? { status: 0, stdout: "tool (PostgreSQL) 17.11\n" } : { status: null },
  });
  assert.equal(tools.initdb, "/usr/lib/postgresql/17/bin/initdb");

  const cmds = [];
  assert.throws(
    () => resolveTestPostgresTools({ env: { XMATRIX_TEST_POSTGRES_BIN: "/missing" }, probe: (c) => (cmds.push(c), { status: null }) }),
    /PostgreSQL 17 test tools/,
  );
  assert.deepEqual(cmds, ["/missing/initdb"]);

  assert.throws(
    () => resolveTestPostgresTools({
      env: {},
      probe: (c) => c === "pg_config" ? { status: 1 } : { status: 0, stdout: `tool (PostgreSQL) ${c === "psql" ? "16.9" : "17.11"}` },
    }),
    /No tests were skipped/,
  );
});

test("playwright-runtime-policy, rust-test-threads, and dedicatedMachine bound host concurrency", () => {
  for (const [cpus, expected] of [[1, 1], [4, 3], [8, 6], [12, 8], [64, 8]]) {
    assert.equal(browserWorkerCount(cpus), expected);
  }
  for (const bad of [0, -1, 1.5, Number.NaN]) assert.throws(() => browserWorkerCount(bad), /positive integer/);
  assert.equal(browserTraceMode(true), "on-first-retry");
  assert.equal(browserTraceMode(false), "retain-on-failure");

  for (const [n, expected] of [[1, 1], [2, 1], [3, 1], [4, 2], [15, 7], [16, 8]]) {
    assert.equal(rustTestThreadCount({ available: n, dedicated: false }), expected);
  }
  for (const [n, expected] of [[2, 4], [4, 4], [16, 16]]) {
    assert.equal(rustTestThreadCount({ available: n, dedicated: true }), expected);
  }
  for (const bad of [0, -1, 1.5, Number.NaN]) {
    assert.equal(rustTestThreadCount({ available: bad, dedicated: false }), 1);
    assert.equal(rustTestThreadCount({ available: bad, dedicated: true }), 4);
  }
  assert.equal(dedicatedMachine({ RUNNER_ENVIRONMENT: "github-hosted" }), true);
  assert.equal(dedicatedMachine({ RUNNER_ENVIRONMENT: "self-hosted" }), false);
  assert.equal(dedicatedMachine({}), false);
});

test("workflow-source expands anchors without changing YAML meaning and rejects unknown aliases", () => {
  const src = [
    "jobs:",
    "  first:",
    "    runs-on: &runner ubuntu-24.04",
    "    steps:",
    "      - &checkout",
    "        uses: actions/checkout@v6",
    "        with:",
    "          ref: '${{ inputs.ref }}'",
    "      - &verify",
    "        name: Verify checkout",
    "        run: |",
    '          test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"',
    "  second:",
    "    runs-on: *runner",
    "    steps:",
    "      - *checkout",
    "      - *verify",
    "",
  ].join("\n");
  const expanded = expandWorkflowAnchors(src);
  assert.deepEqual(parse(expanded), parse(src));
  assert.doesNotMatch(expanded, /[&*](?:runner|checkout|verify)/u);
  assert.equal(expanded.match(/test "\$\(git rev-parse HEAD\)" = "\$EXPECTED_SHA"/gu).length, 2);
  assert.throws(() => expandWorkflowAnchors("jobs: *missing\n"), /Unknown workflow anchor/u);
});

test("wrangler-d1-readback extracts valid JSON payload past noise and fails closed on empty/malformed output", () => {
  const notice = "Proxy environment variables detected. We'll use your proxy for fetch requests.\n";
  const isPayload = (v) => Array.isArray(v) && v.length > 0 && v.every((e) => e && typeof e === "object" && !Array.isArray(e)) && v.some((e) => Array.isArray(e.results));
  const sample = JSON.stringify([{ results: [{ name: "a" }, { name: "b" }], success: true }]);

  assert.equal(parseWranglerJsonValue(notice + sample, isPayload)[0].results.length, 2);
  assert.deepEqual(
    parseWranglerJsonValue(`Fetching [remote] {cached}\nnote {} and [1, 2] and [{"unrelated": true}]\n${sample}\ntrailing {y} [z]\n`, isPayload)[0].results.map((r) => r.name),
    ["a", "b"],
  );
  const withBrackets = JSON.stringify([{ results: [{ name: "code", note: 'a ] and a } and a \\" quote' }], success: true }]);
  assert.equal(parseWranglerJsonValue(notice + withBrackets, isPayload)[0].results[0].name, "code");

  for (const [input, pattern] of [
    ["", /no output/],
    ["   \n", /no output/],
    ['note {} and [1, 2] and [{"unrelated": true}]\n', /no wrangler JSON payload/],
    ["Authentication error [code: 10000]\n", /no wrangler JSON payload/],
  ]) {
    assert.throws(() => parseWranglerJsonValue(input, isPayload), pattern);
  }
});

test("postgres-connection-report summarizes pool waiting, assesses budgets, and queries analytics endpoints", async () => {
  const pool = (minute, shard, waiting, size = 4) => ({
    dimensions: { datetimeMinute: minute, poolShardId: shard },
    max: { waitingClients: waiting, currentPoolSize: size },
  });
  assert.deepEqual(
    summarizePoolWaiting([pool("m1", "a", 0), pool("m1", "b", 3), pool("m2", "a", 0), pool("m2", "b", 0), pool("m3", "a", 1, 6)]),
    { minutes: 3, waitingMinutes: 2, largestPool: 6 },
  );
  const ok = assessConnectionReport({
    operations: [{ operation: "message.append", sessions: 10, seconds: 3, round_trips: 11, over_1s: 0 }],
    classes: [{ class: "background", seconds: 10 }, { class: "request", seconds: 90 }],
    nested: [],
    waiting: { minutes: 100, waitingMinutes: 5, largestPool: 4 },
  });
  assert.deepEqual(ok.failures, []);
  assert.equal(ok.backgroundShare, 0.1);

  const bad = assessConnectionReport({
    operations: [{ operation: "content.ref.commit", sessions: 5, seconds: 9, round_trips: 18.3, over_1s: 2 }],
    classes: [{ class: "background", seconds: 60 }, { class: "request", seconds: 40 }],
    nested: [{ outer_operation: "registration.launch.commit", inner_operation: "registration.launch.machine-name", sessions: 2 }],
    waiting: { minutes: 100, waitingMinutes: 39, largestPool: 1 },
  });
  assert.equal(bad.failures.length, 4);
  for (const [idx, re] of [[0, /39\.0% of minutes/], [1, /60\.0% of connection time/], [2, /^2 sessions/], [3, /content\.ref\.commit \(18\.3\)/]]) {
    assert.match(bad.failures[idx], re);
  }

  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push(String(url));
    if (String(url).endsWith("/graphql")) {
      return Response.json({ data: { viewer: { accounts: [{ hyperdrivePoolSizesAdaptiveGroups: [pool("m1", "a", 2, 1)] }] } } });
    }
    const sql = String(init.body);
    return Response.json({
      data: /AS class/.test(sql) ? [{ class: "request", sessions: 1, seconds: 1 }]
        : /outer_operation/.test(sql) ? [] : [{ operation: "page.read", sessions: 1, seconds: 1, round_trips: 4, over_1s: 0 }],
    });
  };
  const report = await connectionReport({ account: "a".repeat(32), token: "t", hours: 2, config: "c" }, fetchImpl);
  assert.equal(asked.filter((u) => u.endsWith("/analytics_engine/sql")).length, 3);
  assert.equal(report.waitingMinuteShare, 1);
  const text = formatConnectionReport(report);
  assert.match(text, /Minutes with a request waiting: 1 of 1/);
  assert.match(text, /OVER BUDGET:\n- requests waited/);
});

test("hub-live-signal validates keys, polls past 404 until live, and aborts on failure or SHA mismatch", async () => {
  const sha = "b".repeat(40);
  assert.equal(hubLiveKey({ runId: "1234", attempt: "2", sha }), `handoffs/hub-live/1234/2/${sha}.json`);
  assert.throws(() => hubLiveKey({ runId: "../x", attempt: "1", sha }), /numeric/u);
  assert.throws(() => hubLiveKey({ runId: "1234", attempt: "1", sha: "short" }), /40-character/u);

  const mockBody = (obj) => ({ Body: Readable.from([Buffer.from(JSON.stringify(obj))]) });
  const notFound = Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
  let reads = 0;
  let now = 0;
  const live = await waitForHubLiveSignal({
    client: { send: async () => (++reads < 3 ? Promise.reject(notFound) : mockBody({ runId: "10", attempt: "1", deploySha: sha, status: "live" })) },
    bucket: "b",
    runId: "10",
    attempt: "1",
    sha,
    timeoutMs: 10_000,
    pollMs: 500,
    sleep: async (ms) => { now += ms; },
    now: () => now,
  });
  assert.equal(live.status, "live");
  assert.equal(reads, 3);

  for (const [payload, pattern] of [
    [{ runId: "10", attempt: "1", deploySha: sha, status: "failed" }, /reported failure/u],
    [{ runId: "10", attempt: "1", deploySha: "c".repeat(40), status: "live" }, /does not match/u],
  ]) {
    await assert.rejects(
      () => waitForHubLiveSignal({ client: { send: async () => mockBody(payload) }, bucket: "b", runId: "10", attempt: "1", sha }),
      pattern,
    );
  }
});

test("ci-cargo-fetch retries transient network/503/timeout failures up to 3 attempts and fails fast on hard errors", async () => {
  const runSeq = (results) => {
    const calls = [];
    const delays = [];
    return {
      calls,
      delays,
      options: { run: (...a) => (calls.push(a), results[calls.length - 1]), delay: async (ms) => { delays.push(ms); }, output: () => {} },
    };
  };
  const ok = { status: 0 };
  const reset = { status: 101, stderr: "download of cl/ap/clap_builder failed\nCaused by:\n  [56] Failure when receiving data from the peer (Recv failure: Connection was reset)" };

  for (const [results, expectedCalls, expectedDelays] of [
    [[ok], 1, []],
    [[reset, ok], 2, [5_000]],
    [[{ status: 101, stderr: "failed to get successful HTTP response: 503 Service Unavailable" }, ok], 2, [5_000]],
    [[{ status: null, signal: "SIGTERM", error: Object.assign(new Error("ETIMEDOUT"), { code: "ETIMEDOUT" }), stderr: "Downloaded tower" }, ok], 2, [5_000]],
  ]) {
    const seq = runSeq(results);
    await fetchRustDependencies(seq.options);
    assert.equal(seq.calls.length, expectedCalls);
    assert.deepEqual(seq.delays, expectedDelays);
    for (const [, args, opts] of seq.calls) {
      assert.deepEqual(args, ["fetch", "--locked", "--target", "x86_64-pc-windows-msvc"]);
      assert.equal(opts.timeout, 120_000);
    }
  }
  const exhausted = runSeq([reset, reset, reset]);
  await assert.rejects(fetchRustDependencies(exhausted.options), /attempt 3/);
  assert.deepEqual(exhausted.delays, [5_000, 5_000]);

  for (const hard of [
    { status: 101, stderr: "the lock file needs to be updated but --locked was passed" },
    { status: 101, stderr: "failed to get successful HTTP response: 403 Forbidden" },
    { status: 101, stderr: "checksum for dependency changed between lock files" },
    { status: null, error: Object.assign(new Error("ENOENT"), { code: "ENOENT" }), stderr: reset.stderr },
    { status: null, signal: "SIGTERM", stderr: reset.stderr },
  ]) {
    const seq = runSeq([hard]);
    await assert.rejects(fetchRustDependencies(seq.options), /attempt 1/);
    assert.equal(seq.calls.length, 1);
    assert.deepEqual(seq.delays, []);
  }
});

test("ci-playwright-port leases free ports, steps past busy or leased ports, and shares lease dir across worktrees", async () => {
  const listen = (port) => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.once("listening", () => res(s)); s.listen(port); });
  const close = (s) => new Promise((res) => s.close(res));

  assert.equal(preferredPlaywrightPort({ GITHUB_ACTIONS: "true" }, 4242), 24_611);
  const local = preferredPlaywrightPort({ CI: "1" }, 4242);
  assert.notEqual(local, 24_611);
  assert.equal(local, preferredPlaywrightPort({ CI: "1" }, 4242));
  assert.ok(path.isAbsolute(portLeaseDir({})) && !portLeaseDir({}).startsWith(process.cwd()));

  const probe = await listen(0);
  const free = probe.address().port;
  await close(probe);
  const first = await leasePort({ preferred: free, isFree: playwrightPortIsFree });
  try {
    assert.equal(first.port, free);
    assert.equal(await playwrightPortIsFree(first.port), true);
    const second = await leasePort({ preferred: free, pid: process.ppid, isFree: playwrightPortIsFree });
    try {
      assert.notEqual(second.port, first.port);
    } finally {
      second.release();
    }
  } finally {
    first.release();
  }

  const leftover = await listen(0);
  let lease;
  try {
    lease = await leasePort({ preferred: leftover.address().port, isFree: playwrightPortIsFree });
    assert.notEqual(lease.port, leftover.address().port);
    const usable = await listen(lease.port);
    await close(usable);
  } finally {
    lease?.release();
    await close(leftover);
  }
});

test("playwright-linux-deps parses missing deps, refreshes private apt index on 404, and scopes hosted WebKit install", async () => {
  assert.deepEqual(parseMissingPackages("Missing system dependencies (3):\n  libnspr4\n  libnss3\n  libx11-6\n\nChromium 142.0"), ["libnspr4", "libnss3", "libx11-6"]);
  assert.deepEqual(parseMissingPackages("All system dependencies are installed.\n"), []);
  const entries = playwrightLinuxLibraryPath("/tmp/playwright-deps", "/existing/libs").split(path.delimiter);
  assert.equal(entries.at(-1), "/existing/libs");
  assert.ok(entries.some((e) => e.endsWith(path.join("current", "usr", "lib"))));

  await withTempDir("playwright-apt-test-", async (dir) => {
    const calls = [];
    const result = await downloadPlaywrightPackages(dir, ["liba", "libb"], (cmd, args, opts) => {
      calls.push({ cmd, args, opts });
      return calls.length === 1 ? { status: 100, stderr: "E: Failed to fetch package.deb 404  Not Found\n" } : { status: 0 };
    });
    assert.equal(calls.length, 3);
    assert.equal(result, path.join(dir, "retry"));
    assert.equal(calls[1].args.at(-1), "update");
    assert.deepEqual(calls[2].args.slice(-3), calls[0].args);
    for (const { cmd, args, opts } of calls.slice(1)) {
      assert.equal(cmd, "apt-get");
      assert.equal(opts.cwd, result);
      assert.equal(path.basename(opts.env.APT_CONFIG), "test-postgres-apt.conf");
      assert.ok(args.includes(`Dir::State::lists=${path.join(dir, "lists")}`));
      assert.ok(args.includes(`Dir::Cache=${path.join(dir, "cache")}`));
    }
  });

  let dlCalls = 0;
  const dl = (status) => downloadPlaywrightPackages("unused", ["liba"], () => ({ status: (dlCalls++, status) }));
  assert.equal(await dl(0), "unused");
  await assert.rejects(dl(100), /code 100/);
  assert.equal(dlCalls, 2);

  const hosted = { RUNNER_ENVIRONMENT: "github-hosted" };
  const calls = [];
  const rec = (c, a) => calls.push([c, a]);
  assert.equal(installHostedWebKitDeps(["chromium", "webkit"], {}, rec), false);
  assert.equal(installHostedWebKitDeps(["chromium", "webkit"], { RUNNER_ENVIRONMENT: "self-hosted" }, rec), false);
  assert.equal(installHostedWebKitDeps(["chromium"], hosted, rec), false);
  assert.equal(installHostedWebKitDeps(["chromium", "webkit"], hosted, rec), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], process.execPath);
  assert.deepEqual(calls[0][1].slice(1), ["install-deps", "chromium", "webkit"]);
  assert.throws(() => installHostedWebKitDeps(["webkit"], hosted, () => { throw new Error("dependency installation failed"); }), /dependency installation failed/);
});

test("setup-test-postgres-release verifies tagged Hub deployment reuses its exact request gate", () => {
  const request = expandWorkflowAnchors(readRepoFile(".github/workflows/production-release-request.yml"));
  assert.match(request.slice(request.indexOf("\n  ci:"), request.indexOf("\n  ios:")), /uses: \.\/\.github\/workflows\/ci\.yml[\s\S]*ref: \$\{\{ needs\.plan\.outputs\.deploy_sha \}\}/u);
  const ci = expandWorkflowAnchors(readRepoFile(".github/workflows/ci.yml"));
  const ciHub = ci.slice(ci.indexOf("\n  hub:"), ci.indexOf("\n  desktop:"));
  const checkout = ciHub.indexOf('git checkout --detach "$CI_RELEASE_REF"');
  const bootstrap = ciHub.indexOf("run: bash scripts/setup-test-postgres.sh");
  const gate = ciHub.indexOf("node scripts/ci.mjs ${{ matrix.partition }}");
  assert.ok(checkout >= 0 && bootstrap > checkout && gate > bootstrap);

  const wf = workflowSourceForJobs(readRepoFile(".github/workflows/server-release.yml"), ["hub"]);
  const tagged = wf.indexOf("name: Verify exact clean tagged checkout");
  const proof = wf.indexOf("name: Reverify exact selected request before reusing its test result");
  const deploy = wf.indexOf("name: Deploy tagged Hub to production");
  assert.ok(tagged >= 0 && proof > tagged && deploy > proof);
  assert.match(wf.slice(proof, deploy), /uses: \.\/\.github\/actions\/reverify-release-gate[\s\S]*component: hub/u);
  assert.match(readRepoFile(".github/actions/reverify-release-gate/action.yml"), /scripts\/release-commit\.mjs", process\.env\.RELEASE_CHANNEL === "stable" \? "verify-cut" : "verify",/u);
  assert.doesNotMatch(wf, /node scripts\/ci\.mjs hub|run: bash scripts\/setup-test-postgres\.sh/u);
  assert.doesNotMatch(wf.slice(tagged, deploy), /continue-on-error|CLOUDFLARE_API_TOKEN/u);
});

test("ci-android-toolchain discovers Homebrew JDK and complete SDK while respecting explicit env", () => {
  const HOME = "/Users/example";
  const fake = (list) => { const s = new Set(list); return (c) => s.has(c); };
  const jdk = (r) => [r, path.join(r, "bin", "java")];
  const sdk = (r) => [r, path.join(r, "platforms"), path.join(r, "platform-tools")];
  assert.equal(androidToolchainEnv({ env: {}, platform: "darwin", homeDir: HOME, exists: fake(jdk("/opt/homebrew/opt/openjdk@21")) }).JAVA_HOME, "/opt/homebrew/opt/openjdk@21");
  assert.equal(androidToolchainEnv({ env: { JAVA_HOME: "/explicit" }, platform: "darwin", homeDir: HOME, exists: fake(jdk("/opt/homebrew/opt/openjdk@21")) }).JAVA_HOME, undefined);
  assert.equal(androidToolchainEnv({ env: {}, platform: "darwin", homeDir: HOME, exists: fake(["/opt/homebrew/opt/openjdk@21"]) }).JAVA_HOME, undefined);
  assert.equal(androidToolchainEnv({ env: {}, platform: "darwin", homeDir: HOME, exists: fake([path.join(HOME, "Library/Android/sdk"), path.join(HOME, "Library/Android/sdk/platforms"), ...sdk(path.join(HOME, "Android/Sdk"))]) }).ANDROID_HOME, path.join(HOME, "Android", "Sdk"));
  assert.equal(androidToolchainEnv({ env: { ANDROID_SDK_ROOT: "/explicit" }, platform: "darwin", homeDir: HOME, exists: fake(sdk(path.join(HOME, "Android/Sdk"))) }).ANDROID_HOME, undefined);
  assert.deepEqual(androidToolchainEnv({ env: {}, platform: "darwin", homeDir: HOME, exists: () => false }), {});
  assert.deepEqual(Object.keys(androidToolchainEnv({ env: { PATH: "/usr/bin" }, platform: "darwin", homeDir: HOME, exists: fake([...jdk("/opt/homebrew/opt/openjdk@21"), ...sdk(path.join(HOME, "Android/Sdk"))]) })).sort(), ["ANDROID_HOME", "JAVA_HOME"]);
  assert.deepEqual(javaHomeCandidates("win32", HOME), []);
  assert.deepEqual(androidSdkCandidates("win32", HOME), [path.join(HOME, "Android", "Sdk")]);
  assert.deepEqual(javaHomeCandidates(), javaHomeCandidates(process.platform, os.homedir()));
  const real = androidToolchainEnv();
  assert.equal(typeof real, "object");
  if (process.env.JAVA_HOME) assert.equal(real.JAVA_HOME, undefined);
});

test("beta-ui-walkthrough and harness-matrix validate secret redaction, sharding, and summary rendering", () => {
  assert.deepEqual(hasBetaQaSecrets({}), { ok: false, missing: ["BETA_QA_EMAIL", "BETA_QA_PASSWORD", "BETA_QA_CHANNEL_ID"] });
  assert.deepEqual(hasBetaQaSecrets({ BETA_QA_EMAIL: "a", BETA_QA_PASSWORD: "b", BETA_QA_CHANNEL_ID: "   " }), { ok: false, missing: ["BETA_QA_CHANNEL_ID"] });
  assert.deepEqual(hasBetaQaSecrets({ BETA_QA_EMAIL: "a", BETA_QA_PASSWORD: "b", BETA_QA_CHANNEL_ID: "c" }), { ok: true, missing: [] });
  for (const [title, concl, ok] of [
    ["Production Release xmatrix-v4.16.1-beta.92 web", "success", true],
    ["Production Release xmatrix-v4.16.1-beta.92 hub,web", "success", true],
    ["Production Release xmatrix-v4.16.1-beta.91 hub", "success", false],
    ["Production Release xmatrix-v4.16.1 web", "success", false],
    ["Production Release xmatrix-v4.16.1-beta.92 web", "failure", false],
  ]) assert.equal(shouldRunForProductionReleaseTitle(title, concl), ok);
  assert.equal(redactSecrets("Login qa@t with password=S!", ["qa@t", "S!"]), "Login [REDACTED] with password=[REDACTED]");
  assert.equal(redactConnectTokens("bash -s -- --connect\n09b0c0c7eeee44f58f331d3751648522"), "bash -s -- --connect\n[REDACTED]");
  assert.equal(redactConnectTokens("xmatrix -Connect abcdef1234567890"), "xmatrix -Connect [REDACTED]");
  assert.equal(redactConnectTokens("ordinary --connect short"), "ordinary --connect short");
  for (const p of [{ channels: [{ id: "1" }] }, { items: [{ id: "2" }] }, { channel: { id: "3" } }, [{ id: "4" }]]) assert.equal(extractChannelsFromPayload(p).length, 1);
  assert.equal(resolveChannelPathFromCatalog([{ id: "c-qa", spaceId: "s-qa" }], "c-qa"), "/app/s-qa/channels/c-qa");
  assert.equal(resolveChannelPathFromCatalog([], "missing"), null);
  assert.match(renderBetaWalkthroughSummary({ releaseLabel: "xmatrix-v4.16.1-beta.95", skippedReason: "missing secrets (BETA_QA_PASSWORD)" }), /Skipped cleanly: missing secrets/u);
  assert.match(renderBetaWalkthroughSummary({ repo: "LambdaLabsHQ/xmatrix", runId: "12345", artifactName: "a", artifactId: "77", releaseLabel: "v", manifest: { videos: { "1280": "b.webm" }, steps: [{ id: "s1", label: "L", width: 1280, screenshot: "s1.png", status: "passed" }] } }), /actions\/runs\/12345\/artifacts\/77[\s\S]*b\.webm[\s\S]*s1\.png/u);
  assert.equal(redactSetupIntentPayload({ intentId: "7db69d69c8674409a2eddc426fd5c149", spaceId: "s", phase: "waiting", registeredHarnesses: [] }, "fb").intentId, "[REDACTED]");
  assert.equal(redactSetupIntentPayload(null, "s").spaceId, "s");

  const presets = loadRealPresets();
  assert.ok(presets.length >= 30 && !presets.some((p) => p.id === "custom") && presets.some((p) => p.id === "codex"));
  assert.deepEqual(detectChangedPresetsFromJson([{ id: "codex", management: { version: { command: "codex" } } }, { id: "custom", management: {} }], [{ id: "codex", management: { version: { command: "codex", args: ["-v"] } } }, { id: "new", management: {} }, { id: "custom", management: { changed: true } }]), ["codex", "new"]);
  const shards = shardList(Array.from({ length: 10 }, (_, i) => `p${i}`), 4);
  assert.deepEqual(shards.map((s) => s.length), [3, 3, 2, 2]);
  const { env } = buildCleanSandboxEnv("/tmp/sb", "linux", { PATH: "/usr/local/bin:/usr/bin", OPENAI_API_KEY: "sk", GITHUB_TOKEN: "gh", HTTPS_PROXY: "http://127.0.0.1:7897" }, true);
  assert.equal(env.HOME, "/tmp/sb/home");
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.HTTPS_PROXY, "http://127.0.0.1:7897");
  assert.equal(env.PATH.includes("/usr/local/bin"), false);
  const md = renderMatrixMarkdown([
    { os: "linux", presets: [{ presetId: "opencode", os: "linux", durationMs: 12000, actions: { install: { status: "pass", version: "2.3.0" }, check: { status: "fail", exitCode: 1, outputTail: "Database is not empty" }, login_start: { status: "pass", verificationHost: "auth.openai.com" } } }], scenarios: [{ scenario: "opencode-stale-db", os: "linux", status: "fail", durationMs: 4000, summary: "check=fail" }] },
    { os: "windows", presets: [], scenarios: [{ scenario: "win-path", os: "windows", status: "fail", durationMs: 1000, summary: "C:\\tmp\\\nfoo\\|bar|baz" }] },
  ]);
  assert.match(md, /1 with failures[\s\S]*✅ 2\.3\.0[\s\S]*❌ \(exit 1\)[\s\S]*\| `win-path` \| windows \| ❌ \| C:\\\\tmp\\\\ foo\\\\\\\|bar\\\|baz \| 1s \|[\s\S]*Database is not empty/u);
});
