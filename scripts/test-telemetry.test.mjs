import { pathToFileURL } from "node:url";
import { assert, fs, path, test, withTempDir, writeFixtureFiles } from "./script-test-fixture.mjs";
import {
  createNodeSuiteTelemetry,
  orderFilesByHistory,
  parseShard,
  planWeightedWaves,
  readTimingHistory,
  shardFilesByHistory,
  updateTimingHistory,
} from "./test-telemetry/node-suite.mjs";
import { sanitizeNodeTestEvent } from "./test-telemetry/node-test-reporter.mjs";
import { sampleLinuxProcessTree } from "./test-telemetry/resources.mjs";

const FIXTURE_TIMEOUT_MS = 60_000;

async function withSuiteFixture(prefix, files, run, telemetryOpts = {}) {
  return withTempDir(prefix, async (root) => {
    fs.chmodSync(root, 0o700);
    await writeFixtureFiles(root, files);
    const out = path.join(root, "artifacts");
    const telemetry = createNodeSuiteTelemetry({
      suite: prefix,
      rootDirectory: root,
      allFiles: Object.keys(files).filter((f) => f.endsWith(".test.mjs")).sort(),
      concurrency: 1,
      timeoutMs: FIXTURE_TIMEOUT_MS,
      historyFile: path.join(root, "missing-history.json"),
      artifactFile: path.join(out, "run.json"),
      historyOutputFile: path.join(out, "history.json"),
      ...telemetryOpts,
    });
    return run({ root, out, telemetry });
  });
}

test("reporter sanitizes secrets, history orders/adapts durations, waves/shards balance, and Linux sampler sums trees", async () => {
  await withTempDir("xmatrix-telemetry-pure-", async (root) => {
    const file = path.join(root, "test", "safe.test.mjs");
    const complete = sanitizeNodeTestEvent({ type: "test:complete", data: { name: "test/safe.test.mjs", file, details: { duration_ms: 12.5, passed: false } } }, root);
    const failure = sanitizeNodeTestEvent({ type: "test:fail", data: { file, details: { error: { failureType: "testTimeoutFailure", message: "Bearer must-not-appear", stack: "private/local/path" } } } }, root);
    assert.deepEqual(complete, { kind: "file_complete", file: "test/safe.test.mjs", durationMs: 12.5, passed: false });
    assert.deepEqual(failure, { kind: "failure", file: "test/safe.test.mjs", timeout: true });
    assert.doesNotMatch(JSON.stringify([complete, failure]), /Bearer|must-not-appear|private\/local/u);

    const histFile = path.join(root, "history.json");
    fs.writeFileSync(histFile, JSON.stringify({
      schemaVersion: 1,
      suite: "hub",
      files: {
        "test/short.test.mjs": { durationMs: 10, peakRssBytes: 50, samples: 2 },
        "test/long.test.mjs": { durationMs: 500, peakRssBytes: 5, samples: 3 },
        "../outside.test.mjs": { durationMs: 100_000 },
      },
    }));
    const history = readTimingHistory(histFile, "hub");
    assert.deepEqual(orderFilesByHistory(["test/unknown.test.mjs", "test/short.test.mjs", "test/long.test.mjs"], history), ["test/unknown.test.mjs", "test/long.test.mjs", "test/short.test.mjs"]);
    assert.equal(history.files["../outside.test.mjs"], undefined);

    const rec = (file, durationMs, status) => [{ file, durationMs, peakRssBytes: 100, peakFdCount: 20, status }];
    const timedOut = updateTimingHistory(history, rec("test/long.test.mjs", 1_000, "timeout"), "a".repeat(40), "2026-07-19T00:00:00.000Z");
    assert.deepEqual([timedOut.files["test/long.test.mjs"].durationMs, timedOut.files["test/long.test.mjs"].timeouts], [500, 1]);
    const failed = updateTimingHistory(history, rec("test/long.test.mjs", 5, "failed"), "d".repeat(40), "2026-07-19T00:00:30.000Z");
    assert.deepEqual([failed.files["test/long.test.mjs"].durationMs, failed.files["test/long.test.mjs"].failures], [500, 1]);
    assert.equal(updateTimingHistory(timedOut, rec("test/long.test.mjs", 1_000, "passed"), "b".repeat(40), "2026-07-19T00:01:00.000Z").files["test/long.test.mjs"].durationMs, 650);
    assert.equal(
      updateTimingHistory({ schemaVersion: 1, suite: "hub", files: { "test/monolith.test.mjs": { durationMs: 60_000, peakRssBytes: 100, peakFdCount: 20, samples: 5, failures: 0, timeouts: 0 } } }, rec("test/monolith.test.mjs", 7_000, "passed"), "e".repeat(40), "2026-07-19T00:01:30.000Z").files["test/monolith.test.mjs"].durationMs,
      20_250,
    );
    assert.equal(updateTimingHistory(history, rec("test/new.test.mjs", 5, "failed"), "c".repeat(40), "2026-07-19T00:02:00.000Z").files["test/new.test.mjs"], undefined);

    const files = Array.from({ length: 20 }, (_, i) => `test/file-${i}.test.mjs`);
    const heavyHist = {
      schemaVersion: 1,
      suite: "fixture",
      files: Object.fromEntries(files.map((f, i) => [f, { durationMs: i === 0 ? 30_000 : i === 3 ? 300_000 : 1_000 + i, peakRssBytes: i === 1 ? 800_000_000 : i === 3 ? 400_000_000 : 80_000_000, peakFdCount: i === 2 ? 800 : i === 3 ? 80 : 8, timeouts: i === 3 ? 1 : 0 }])),
    };
    const plan = planWeightedWaves(files, heavyHist, { concurrency: 4, maxWaves: 4, weightSlotsPerWave: 1 });
    assert.deepEqual([plan.waves.length, plan.knownFiles, plan.unknownFiles, plan.censoredFiles], [4, 20, 0, 1]);
    assert.deepEqual(plan.waves.flatMap((w) => w.files).sort(), [...files].sort());
    assert.equal(new Set(files.slice(0, 4).map((f) => plan.waves.findIndex((w) => w.files.includes(f)))).size, 4);
    assert.equal(planWeightedWaves(files, heavyHist, { concurrency: 10, maxWaves: 8 }).waves.length, 4);
    assert.equal(planWeightedWaves(files, heavyHist, { concurrency: 3, maxWaves: 8 }).waves.length, 1);

    const fallbackHist = {
      schemaVersion: 1,
      suite: "fixture",
      files: {
        "test/a.test.mjs": { durationMs: 100, peakRssBytes: 10, peakFdCount: 2, timeouts: 0 },
        "test/b.test.mjs": { durationMs: 200, peakRssBytes: 20, peakFdCount: 4, timeouts: 0 },
        "test/t.test.mjs": { durationMs: 300_000, peakRssBytes: 30, peakFdCount: 6, timeouts: 1 },
      },
    };
    const fbPlan = planWeightedWaves(["test/a.test.mjs", "test/b.test.mjs", "test/t.test.mjs", "test/new.test.mjs"], fallbackHist, { concurrency: 2, maxWaves: 2, weightSlotsPerWave: 1 });
    assert.deepEqual([fbPlan.fallbackDurationMs, fbPlan.censoredFiles, fbPlan.knownFiles, fbPlan.unknownFiles], [100, 1, 3, 1]);
    assert.ok(Math.max(...fbPlan.waves.map((w) => w.estimatedWeightMs)) < Math.min(...fbPlan.waves.map((w) => w.estimatedWeightMs)) * 2);
    assert.throws(() => planWeightedWaves(["test/dup.test.mjs", "test/dup.test.mjs"], fallbackHist, { concurrency: 1 }), /duplicate files/);

    const shardHist = { files: { a: { durationMs: 90 }, b: { durationMs: 60 }, c: { durationMs: 50 }, d: { durationMs: 40 } } };
    const shards = [0, 1].map((index) => shardFilesByHistory(["a", "b", "c", "d", "e"], shardHist, { index, count: 2 }));
    assert.deepEqual(shards, [["e", "b", "d"], ["a", "c"]]);
    assert.deepEqual(parseShard("2/3"), { index: 1, count: 3 });
    assert.equal(parseShard(undefined), null);
    for (const invalid of ["0/2", "3/2", "1", "a/b", "1/0"]) assert.throws(() => parseShard(invalid));

    const proc = path.join(root, "proc");
    for (const [pid, ppid, rssKb, fds] of [[100, 1, 20, 2], [101, 100, 30, 3], [102, 101, 40, 4], [200, 1, 999, 5]]) {
      const pdir = path.join(proc, String(pid));
      fs.mkdirSync(path.join(pdir, "fd"), { recursive: true });
      fs.writeFileSync(path.join(pdir, "stat"), `${pid} (fixture) S ${ppid} 0 0 0\n`);
      fs.writeFileSync(path.join(pdir, "status"), `Name:\tfixture\nVmRSS:\t${rssKb} kB\n`);
      for (let fd = 0; fd < fds; fd += 1) fs.writeFileSync(path.join(pdir, "fd", String(fd)), "");
    }
    assert.deepEqual(sampleLinuxProcessTree(100, proc), { scope: "process_tree", rssBytes: 90 * 1024, fdCount: 9, processCount: 3 });
  });
});

test("ordered lanes, isolated worker imports, and in-process pure batches honor env, preloads, and telemetry", async () => {
  const parentBatch = process.env.XMATRIX_ACTIONS_CLEANUP_BATCH;
  await withTempDir("xmatrix-ordered-", async (root) => {
    const marker = path.join(root, "started.txt");
    await writeFixtureFiles(root, Object.fromEntries([["a-second.test.mjs", "a"], ["z-first.test.mjs", "z"]].map(([f, m]) => [
      `test/${f}`,
      `import { appendFileSync } from "node:fs"; import { test } from "node:test"; import assert from "node:assert/strict";\nappendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(`${m}\n`)});\ntest(${JSON.stringify(m)}, () => { assert.equal(process.env.XMATRIX_ACTIONS_CLEANUP_BATCH, "isolated-lane"); });\n`,
    ])));
    const out = path.join(root, "artifacts");
    const telemetry = createNodeSuiteTelemetry({ suite: "ordered", rootDirectory: root, allFiles: ["test/a-second.test.mjs", "test/z-first.test.mjs"], concurrency: 1, timeoutMs: FIXTURE_TIMEOUT_MS, historyFile: path.join(root, "none.json"), artifactFile: path.join(out, "run.json"), historyOutputFile: path.join(out, "h.json") });
    assert.equal(telemetry.runLane("ordered", 1, ["test/z-first.test.mjs", "test/a-second.test.mjs"], { env: { XMATRIX_ACTIONS_CLEANUP_BATCH: "isolated-lane" } }).status, 0);
    assert.equal(process.env.XMATRIX_ACTIONS_CLEANUP_BATCH, parentBatch);
    assert.equal(fs.readFileSync(marker, "utf8"), "z\na\n");
    assert.deepEqual(telemetry.finish().artifact.files.map(({ file, status }) => [file, status]), [["test/a-second.test.mjs", "passed"], ["test/z-first.test.mjs", "passed"]]);
  });

  await withTempDir("xmatrix-imports-", async (root) => {
    const marker = path.join(root, "imports.ndjson");
    const preload1 = path.join(root, "p1.mjs");
    const preload2 = path.join(root, "p2.mjs");
    const testBody = 'import { test } from "node:test"; import assert from "node:assert/strict";\ntest("isolated", () => { assert.deepEqual(globalThis.importFixture.order, ["first", "second"]); assert.equal(globalThis.importFixture.touched, undefined); globalThis.importFixture.touched = true; });\n';
    await writeFixtureFiles(root, {
      "p1.mjs": `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(marker)}, JSON.stringify({ pid: process.pid, context: process.env.NODE_TEST_CONTEXT }) + "\\n");\nglobalThis.importFixture = { order: ["first"] };\n`,
      "p2.mjs": 'globalThis.importFixture.order.push("second");\n',
      "test/first.test.mjs": testBody,
      "test/second.test.mjs": testBody,
    });
    const out = path.join(root, "artifacts");
    const files = ["test/first.test.mjs", "test/second.test.mjs"];
    const telemetry = createNodeSuiteTelemetry({ suite: "imp", rootDirectory: root, allFiles: files, concurrency: 1, imports: [pathToFileURL(preload1).href, pathToFileURL(preload2).href], timeoutMs: FIXTURE_TIMEOUT_MS, historyFile: path.join(root, "none.json"), artifactFile: path.join(out, "run.json"), historyOutputFile: path.join(out, "h.json") });
    assert.equal(telemetry.runLane("imports", 1, files).status, 0);
    const records = fs.readFileSync(marker, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(records.length, 2);
    assert.equal(new Set(records.map((r) => r.pid)).size, 2);
    assert.ok(records.every((r) => r.context));
    assert.ok(telemetry.finish().artifact.files.every((f) => f.status === "passed" && f.peakRssBytes > 0 && f.resourceSamples >= 2));
  });

  await withTempDir("xmatrix-inproc-", async (root) => {
    const marker = path.join(root, "preload.txt");
    await writeFixtureFiles(root, {
      "preload.mjs": `import { appendFileSync } from "node:fs"; appendFileSync(${JSON.stringify(marker)}, String(process.pid) + "\\n"); globalThis.inprocPreloadLoaded = true;\n`,
      "test/ok.test.mjs": 'import { test } from "node:test"; import assert from "node:assert/strict"; test("ok", () => { assert.equal(globalThis.inprocPreloadLoaded, true); });\n',
      "test/bad.test.mjs": 'import { test } from "node:test"; import assert from "node:assert/strict"; test("bad", () => { assert.equal(1, 2); });\n',
    });
    const out = path.join(root, "artifacts");
    const telemetry = createNodeSuiteTelemetry({ suite: "inproc", rootDirectory: root, allFiles: ["test/ok.test.mjs", "test/bad.test.mjs"], concurrency: 1, imports: [pathToFileURL(path.join(root, "preload.mjs")).href], timeoutMs: FIXTURE_TIMEOUT_MS, historyFile: path.join(root, "none.json"), artifactFile: path.join(out, "run.json"), historyOutputFile: path.join(out, "h.json") });
    assert.equal((await telemetry.runLaneAsync("pure#1", 1, ["test/ok.test.mjs", "test/bad.test.mjs"], { isolation: "none" })).status, 1);
    assert.equal(fs.readFileSync(marker, "utf8").trim().split("\n").length, 1);
    assert.deepEqual(telemetry.finish().artifact.counts, { passed: 1, failed: 1, timeout: 0, incomplete: 0, notRun: 0 });
  });
});

test("concurrent async lanes overlap, focused waves record telemetry, and hardTimeoutMs reaps hung descendants", async () => {
  await withTempDir("xmatrix-async-", async (root) => {
    const overlapFile = (self, other) => `import { existsSync, writeFileSync } from "node:fs"; import path from "node:path"; import { test } from "node:test";\ntest("${self}", async () => { writeFileSync(path.join(${JSON.stringify(root)}, "${self}.started"), ""); while (!existsSync(path.join(${JSON.stringify(root)}, "${other}.started"))) await new Promise((r) => setTimeout(r, 10)); });\n`;
    await writeFixtureFiles(root, {
      "test/left.test.mjs": overlapFile("left", "right"),
      "test/right.test.mjs": overlapFile("right", "left"),
      "test/fail.test.mjs": 'import { test } from "node:test"; test("fail", () => { throw new Error("expected"); });\n',
    });
    const out = path.join(root, "artifacts");
    const telemetry = createNodeSuiteTelemetry({ suite: "async", rootDirectory: root, allFiles: ["test/fail.test.mjs", "test/left.test.mjs", "test/right.test.mjs"], concurrency: 2, timeoutMs: FIXTURE_TIMEOUT_MS, historyFile: path.join(root, "none.json"), artifactFile: path.join(out, "run.json"), historyOutputFile: path.join(out, "h.json") });
    assert.deepEqual((await Promise.all([telemetry.runLaneAsync("left", 1, ["test/left.test.mjs"]), telemetry.runLaneAsync("right", 1, ["test/right.test.mjs"])])).map((r) => r.status), [0, 0]);
    assert.equal((await telemetry.runLaneAsync("fail", 1, ["test/fail.test.mjs"])).status, 1);
    assert.deepEqual(telemetry.finish().artifact.files.map(({ file, lane, status }) => [file, lane, status]), [["test/fail.test.mjs", "fail", "failed"], ["test/left.test.mjs", "left", "passed"], ["test/right.test.mjs", "right", "passed"]]);
  });

  await withTempDir("xmatrix-suite-", async (root) => {
    await writeFixtureFiles(root, {
      "test/fast.test.mjs": 'import { test } from "node:test"; test("fast", () => {});\n',
      "test/slow.test.mjs": 'import { test } from "node:test"; test("slow", async () => new Promise((r) => setTimeout(r, 30)));\n',
      "test/fail.test.mjs": 'import { test } from "node:test"; test("fail", () => { throw new Error("fail"); });\n',
      "history.json": JSON.stringify({ schemaVersion: 1, suite: "fixture", files: { "test/fail.test.mjs": { durationMs: 200, peakRssBytes: null, peakFdCount: null, samples: 1 }, "test/slow.test.mjs": { durationMs: 100, peakRssBytes: null, peakFdCount: null, samples: 1 }, "test/fast.test.mjs": { durationMs: 1, peakRssBytes: null, peakFdCount: null, samples: 1 } } }),
    });
    const artifactFile = path.join(root, "artifacts/run.json");
    const historyOutputFile = path.join(root, "artifacts/history.json");
    const telemetry = createNodeSuiteTelemetry({ suite: "fixture", rootDirectory: root, allFiles: ["test/fail.test.mjs", "test/fast.test.mjs", "test/slow.test.mjs"], concurrency: 2, timeoutMs: FIXTURE_TIMEOUT_MS, historyFile: path.join(root, "history.json"), artifactFile, historyOutputFile, sourceRevision: "b".repeat(40), sampleIntervalMs: 250 });
    const scheduled = telemetry.orderFiles(["test/fast.test.mjs", "test/slow.test.mjs", "test/fail.test.mjs"]);
    assert.deepEqual(scheduled, ["test/fail.test.mjs", "test/slow.test.mjs", "test/fast.test.mjs"]);
    const plan = telemetry.planWaves(scheduled, { maxWaves: 2, weightSlotsPerWave: 1 });
    assert.deepEqual(plan.waves.map((w, i) => telemetry.runLane(`focused-${i + 1}`, 1, w.files).status), [1, 0]);
    const evidence = telemetry.finish();
    const artifact = JSON.parse(fs.readFileSync(artifactFile, "utf8"));
    assert.equal(evidence.artifactSha256.length, 64);
    assert.deepEqual(artifact.counts, { passed: 2, failed: 1, timeout: 0, incomplete: 0, notRun: 0 });
    assert.equal(artifact.policy.ordering, "historical_weighted_waves");
    for (const f of artifact.files) {
      assert.equal(f.status, f.file === "test/fail.test.mjs" ? "failed" : "passed");
      assert.ok(f.durationMs > 0 && f.peakRssBytes > 0 && f.resourceSamples >= 2);
      if (process.platform !== "win32") assert.ok(f.peakFdCount > 0);
    }
    if (process.platform !== "win32") assert.equal(fs.statSync(artifactFile).mode & 0o777, 0o600);
    assert.doesNotMatch(fs.readFileSync(artifactFile, "utf8"), /xmatrix-suite-[^/"]+/u);
    assert.equal(JSON.parse(fs.readFileSync(historyOutputFile, "utf8")).files["test/slow.test.mjs"].samples, 2);
  });

  await withSuiteFixture("xmatrix-lane-hang-", {
    "test/hung.test.mjs": 'import { spawn } from "node:child_process"; import { test } from "node:test"; test("hang", async () => { spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" }); await new Promise(() => {}); });\n',
  }, async ({ telemetry }) => {
    const started = Date.now();
    const res = await telemetry.runLaneAsync("test/hung.test.mjs", 1, ["test/hung.test.mjs"], { hardTimeoutMs: 600, postExitGraceMs: 250 });
    assert.equal(res.timedOut, true);
    assert.equal(res.status, 124);
    assert.ok(Date.now() - started < 10_000);
  });
});
