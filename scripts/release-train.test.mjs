import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import test from "node:test";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { webReleaseCommit } from "./channel-release-probe.mjs";
import {
  api,
  bumpVersion,
  checkStable,
  codeqlAnalyses,
  codeqlLanguages,
  inflightRef,
  intentRef,
  nextBetaVersion,
  normalizeScope,
  parseIntentRef,
  planTrain,
  stableVersion,
  shipHubAlone,
} from "./release-train.mjs";

const MAIN = "c".repeat(40);
const OLD = "a".repeat(40);
const NEWER = "f".repeat(40);
const BETA_COMMIT = "b".repeat(40);
const ancestry = new Map([[OLD, [MAIN]], [MAIN, [MAIN]]]);
const isAncestor = (ancestor, descendant) => ancestry.get(ancestor)?.includes(descendant) ?? false;

function train({ refs, tags = [], states = {}, stables = [] }) {
  return planTrain({
    refs,
    trainSha: MAIN,
    isAncestor,
    tagExists: (tag) => tags.includes(tag),
    productionState: (tag) => states[tag] ?? "none",
    stables,
  });
}

// What claimAndShip writes when a train takes a stable intent.
const stableInflight = (tag, id, scope, candidate = "xmatrix-v1.0.606-beta.2") =>
  inflightRef(tag, id, scope, { bump: "minor", candidate });

test("a scope is canonical, unique and keeps desktop with its cli", () => {
  assert.deepEqual(normalizeScope("web,hub"), ["hub", "web"]);
  assert.deepEqual(normalizeScope("all"), ["hub", "web", "cli", "desktop", "android", "ios"]);
  for (const bad of ["", "hub,hub", "desktop", "hub,server"]) {
    assert.throws(() => normalizeScope(bad), /desktop requires cli/u, bad);
  }
});

test("client languages are scanned on stable only; hub, web and desktop on every train", () => {
  for (const component of ["hub", "web", "desktop"]) {
    for (const channel of ["beta", "stable"]) {
      const languages = codeqlLanguages([component], channel);
      assert.deepEqual(languages, ["actions", "javascript-typescript"], `${channel} ${component}`);
      const analysed = codeqlAnalyses([component], channel);
      assert.deepEqual([...new Set(analysed.map((analysis) => analysis.language))], languages, component);
      assert.equal(new Set(analysed.map((analysis) => analysis.category)).size, analysed.length, component);
    }
  }
  for (const [component, language] of [["cli", "rust"], ["android", "java-kotlin"], ["ios", "swift"]]) {
    assert.deepEqual(codeqlLanguages([component], "beta"), ["actions"], component);
    assert.deepEqual(codeqlAnalyses([component], "beta").map((analysis) => analysis.language), ["actions"], component);
    assert.deepEqual(codeqlLanguages([component], "stable"), ["actions", language], component);
    const stable = codeqlAnalyses([component], "stable");
    assert.deepEqual(stable.map((analysis) => analysis.language), ["actions", language], component);
    assert.equal(stable.find((analysis) => analysis.language === language).category, `/language:${language}`);
  }
  assert.deepEqual(
    codeqlLanguages(["hub", "web", "cli", "desktop", "android", "ios"], "beta"),
    ["actions", "javascript-typescript"],
  );
  assert.deepEqual(
    codeqlLanguages(["web", "cli", "desktop", "android", "ios"], "stable"),
    ["actions", "javascript-typescript", "rust", "java-kotlin", "swift"],
  );
  assert.throws(() => codeqlLanguages(["cli"]), /beta or stable/u);
  assert.throws(() => codeqlAnalyses(["cli"], "dev"), /beta or stable/u);
});

test("the JavaScript and TypeScript halves read every shipped file exactly once, and no test", () => {
  // Paths as CodeQL reads them: a listed directory and everything under it;
  // `**/<dir>/**` anywhere in the path; `**/*.<kind>.*` in the file name.
  const matches = (pattern, file) => {
    if (!pattern.includes("*")) return file === pattern || file.startsWith(`${pattern}/`);
    const dir = /^\*\*\/([^*/]+)\/\*\*$/u.exec(pattern)?.[1];
    if (dir) return file.split("/").slice(0, -1).includes(dir);
    const kind = /^\*\*\/\*(\.[a-z]+\.)\*$/u.exec(pattern)?.[1];
    if (kind) return path.posix.basename(file).includes(kind);
    throw new Error(`unread pattern ${pattern}`);
  };
  const reads = (config, file) => {
    const list = (key) => [...config.matchAll(new RegExp(`^${key}:\\n((?:  - .*\\n?)*)`, "gmu"))]
      .flatMap((match) => match[1].split("\n").filter(Boolean).map((line) => JSON.parse(line.slice(4))));
    const paths = list("paths");
    return (!paths.length || paths.some((pattern) => matches(pattern, file))) &&
      !list("paths-ignore").some((pattern) => matches(pattern, file));
  };
  const halves = codeqlAnalyses(["hub", "web"], "beta").filter((analysis) => analysis.language === "javascript-typescript");
  assert.deepEqual(halves.map((half) => half.part), ["web", "server"]);
  const shipped = ["apps/web/src/app/page.tsx", "apps/web/worker.mjs", "packages/hub/src/index.ts",
    "packages/protocol/src/index.ts", "packages/db/src/space-control.ts", "scripts/release-train.mjs",
    "apps/desktop/src/main.ts", "apps/webhooks/index.ts"];
  for (const file of shipped) {
    assert.equal(halves.filter((half) => reads(half.config, file)).length, 1, file);
  }
  const tests = ["apps/web/e2e/login.spec.ts", "apps/web/src/lib/x.test.ts", "packages/hub/test/a.mjs",
    "packages/cli-rs/crates/core/src/tests/mod.rs", "scripts/release-train.test.mjs", "apps/web/src/__tests__/a.ts"];
  for (const file of tests) {
    assert.equal(halves.filter((half) => reads(half.config, file)).length, 0, file);
  }
});

test("codeql builds swift via autobuild and never uses manual build mode", () => {
  const codeql = readFileSync(new URL("../.github/workflows/codeql.yml", import.meta.url), "utf8");
  assert.match(codeql, /matrix\.language == 'swift' && 'autobuild' \|\| 'none'/u);
  assert.match(codeql, /queries:\s*\$\{\{\s*matrix\.queries\s*\}\}/u);
  assert.doesNotMatch(codeql, /manual/u);
});

test("codeql javascript-typescript analyses include the custom xmatrix query pack", () => {
  const analyses = codeqlAnalyses(["hub", "web"], "beta");
  const jsAnalyses = analyses.filter((a) => a.language === "javascript-typescript");
  assert.equal(jsAnalyses.length, 2);
  for (const a of jsAnalyses) {
    assert.equal(a.queries, "security-extended,./.github/codeql/xmatrix-js-queries");
  }
  const actionsAnalysis = analyses.find((a) => a.language === "actions");
  assert.equal(actionsAnalysis?.queries, "security-extended");
  const packYml = readFileSync(new URL("../.github/codeql/xmatrix-js-queries/qlpack.yml", import.meta.url), "utf8");
  assert.match(packYml, /name:\s*lambdalabshq\/xmatrix-js-queries/u);
  for (const queryFile of ["secret-value-logged.ql", "dynamic-sql-query-argument.ql", "unsafe-dynamic-code-eval.ql"]) {
    const ql = readFileSync(new URL(`../.github/codeql/xmatrix-js-queries/${queryFile}`, import.meta.url), "utf8");
    assert.match(ql, /@id\s+xmatrix\//u, queryFile);
    assert.match(ql, /@kind\s+problem/u, queryFile);
    assert.match(ql, /import javascript/u, queryFile);
  }
});

test("code scanning runs on beta and daily, and no release train waits for it", () => {
  const read = (file) => readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8");
  const request = read("production-release-request.yml");
  assert.doesNotMatch(request, /codeql-action|needs\.codeql|codeql_analyses/u);
  assert.match(request, /\n    needs: \[plan, ci, ios, web_channel_perf\]\n/u);
  const codeql = read("codeql.yml");
  assert.match(codeql, /\n  push:\n    branches: \[beta\]\n    paths-ignore:\n      - docs\/releases\/\*\*\n  schedule:\n/u);
  assert.match(codeql, /release-train\.mjs codeql "\$SCAN"/u);
  // A started scan finishes: cancelling it per push left none completing.
  assert.match(codeql, /\n  cancel-in-progress: false\n/u);
  const scan = (mode) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL("release-train.mjs", import.meta.url)), "codeql", mode], { encoding: "utf8" }));
  assert.deepEqual([...new Set(scan("push").map((analysis) => analysis.language))], ["actions", "javascript-typescript"]);
  assert.deepEqual(
    [...new Set(scan("full").map((analysis) => analysis.language))],
    ["actions", "javascript-typescript", "rust", "java-kotlin", "swift"],
  );
});

test("a stable scope names the stable Web and clients; the hub ships with every beta", () => {
  assert.deepEqual(normalizeScope("all", "stable"), ["web", "cli", "desktop", "android", "ios"]);
  assert.deepEqual(normalizeScope("ios,web,cli", "stable"), ["web", "cli", "ios"]);
  for (const bad of ["hub", "cli,hub", "desktop", ""]) {
    assert.throws(() => normalizeScope(bad, "stable"), /the hub ships with every beta/u, bad);
  }
});

test("intent refs round-trip and reject anything else", () => {
  const open = intentRef("123", ["web", "hub"]);
  assert.equal(open, "refs/release-intents/123/hub+web");
  assert.deepEqual(parseIntentRef(open, OLD), { ref: open, sha: OLD, id: "123", scope: ["hub", "web"], state: "open" });
  const stable = intentRef("124", ["ios", "cli"], { bump: "minor", candidate: "xmatrix-v1.0.606-beta.3" });
  assert.equal(stable, "refs/release-intents/124/cli+ios/minor/xmatrix-v1.0.606-beta.3");
  assert.deepEqual(parseIntentRef(stable, BETA_COMMIT), {
    ref: stable, sha: BETA_COMMIT, id: "124", scope: ["cli", "ios"], state: "open",
    stable: { bump: "minor", candidate: "xmatrix-v1.0.606-beta.3" },
  });
  const inflight = inflightRef("xmatrix-v1.0.606-beta.3", "123", ["hub"]);
  assert.equal(inflight, "refs/release-inflight/xmatrix-v1.0.606-beta.3/123/hub");
  assert.equal(parseIntentRef(inflight, OLD).tag, "xmatrix-v1.0.606-beta.3");
  // In flight, a stable keeps its suffix, so it stays a stable before any tag exists.
  const stableFlight = inflightRef("xmatrix-v1.1.0", "124", ["cli", "ios"], { bump: "minor", candidate: "xmatrix-v1.0.606-beta.3" });
  assert.equal(stableFlight, "refs/release-inflight/xmatrix-v1.1.0/124/cli+ios/minor/xmatrix-v1.0.606-beta.3");
  assert.deepEqual(parseIntentRef(stableFlight, BETA_COMMIT), {
    ref: stableFlight, sha: BETA_COMMIT, id: "124", scope: ["cli", "ios"], tag: "xmatrix-v1.1.0", state: "inflight",
    stable: { bump: "minor", candidate: "xmatrix-v1.0.606-beta.3" },
  });
  const manual = intentRef("125", ["android", "ios"], { bump: "major", candidate: "xmatrix-v1.0.606-beta.3", iosReleaseType: "MANUAL" });
  assert.equal(manual, "refs/release-intents/125/android+ios/major/xmatrix-v1.0.606-beta.3/manual");
  assert.deepEqual(parseIntentRef(manual, BETA_COMMIT), {
    ref: manual, sha: BETA_COMMIT, id: "125", scope: ["android", "ios"], state: "open",
    stable: { bump: "major", candidate: "xmatrix-v1.0.606-beta.3", iosReleaseType: "MANUAL" },
  });
  const wave2Flight = inflightRef("xmatrix-v2.0.0+wave.2", "126", ["web", "cli"], { bump: "same", candidate: "xmatrix-v2.0.1-beta.4" });
  assert.equal(wave2Flight, "refs/release-inflight/xmatrix-v2.0.0+wave.2/126/web+cli/same/xmatrix-v2.0.1-beta.4");
  assert.deepEqual(parseIntentRef(wave2Flight, BETA_COMMIT), {
    ref: wave2Flight, sha: BETA_COMMIT, id: "126", scope: ["web", "cli"], tag: "xmatrix-v2.0.0+wave.2", state: "inflight",
    stable: { bump: "same", candidate: "xmatrix-v2.0.1-beta.4" },
  });
  assert.throws(() => intentRef("127", ["web"], { bump: "major", candidate: "xmatrix-v1.0.606-beta.3", iosReleaseType: "MANUAL" }),
    /requires ios/u);
  assert.equal(parseIntentRef("refs/release-intents/127/web/major/xmatrix-v1.0.606-beta.3/manual", OLD), null);
  assert.throws(() => inflightRef("xmatrix-v1.1.0-beta.1", "124", ["cli"], { bump: "minor", candidate: "xmatrix-v1.0.606-beta.3" }),
    /cannot ship as xmatrix-v1\.1\.0-beta\.1/u);
  assert.equal(parseIntentRef("refs/release-inflight/xmatrix-v1.1.0-beta.1/124/cli/minor/xmatrix-v1.0.606-beta.3", OLD), null);
  for (const bad of ["refs/release-intents/abc/hub", "refs/release-intents/1/web+hub", "refs/release-intents/1/desktop",
    "refs/release-inflight/v1/1/hub", "refs/heads/main", "refs/release-inflight/xmatrix-v1.0.6-rc.1/1/hub",
    "refs/release-intents/1/hub/minor/xmatrix-v1.0.6-beta.1", "refs/release-intents/1/cli/huge/xmatrix-v1.0.6-beta.1",
    "refs/release-intents/1/cli/patch/xmatrix-v1.0.6", "refs/release-intents/1/cli/patch"]) {
    assert.equal(parseIntentRef(bad, OLD), null, bad);
  }
  assert.throws(() => intentRef("1", ["cli"], { bump: "patch", candidate: "xmatrix-v1.0.6" }), /verified beta tag/u);
});

test("queued promotions and recovery refs preserve the reviewed stable wave, including manual iOS", () => {
  const candidate = "xmatrix-v5.1.15-beta.1";
  const stable = { bump: "same", candidate, iosReleaseType: "MANUAL", baseline: "xmatrix-v5.1.14+wave.2" };
  const open = intentRef("81", ["ios"], stable);
  assert.deepEqual(parseIntentRef(open, MAIN).stable, stable);
  const flight = inflightRef("xmatrix-v5.1.14+wave.3", "81", ["ios"], stable);
  assert.deepEqual(parseIntentRef(flight, MAIN).stable, stable);
  assert.equal(parseIntentRef(open.replace(stable.baseline, candidate), MAIN), null);
  assert.equal(parseIntentRef("refs/release-intents/81/ios/base-none", MAIN), null);
  assert.throws(() => intentRef("81", ["ios"], { ...stable, baseline: candidate }), /baseline/u);
  const checked = { ...stable, checkedSha: MAIN };
  assert.deepEqual(parseIntentRef(intentRef("81", ["ios"], checked), BETA_COMMIT).stable, checked);
  assert.deepEqual(parseIntentRef(inflightRef("xmatrix-v5.1.14+wave.3", "81", ["ios"], checked), BETA_COMMIT).stable, checked);
  assert.throws(() => intentRef("81", ["ios"], { ...stable, checkedSha: "bad" }), /revision/u);
  assert.equal(parseIntentRef(open + "/checked-bad", MAIN), null);
  assert.equal(parseIntentRef(open.split("/base-")[0] + "/checked-" + MAIN, MAIN), null);
  assert.equal(parseIntentRef("refs/release-intents/81/web/checked-" + MAIN, MAIN), null);
});

test("a train ships the union of every open beta its revision contains, never a stable with them", () => {
  const result = train({ refs: [
    { ref: "refs/release-intents/20/web", sha: OLD },
    { ref: "refs/release-intents/10/hub", sha: MAIN },
    { ref: "refs/release-intents/30/cli+desktop", sha: NEWER },
    { ref: "refs/release-intents/40/cli/patch/xmatrix-v1.0.606-beta.2", sha: BETA_COMMIT },
    { ref: "refs/release-intents/25/android/minor/xmatrix-v1.0.606-beta.1", sha: BETA_COMMIT },
  ] });
  assert.deepEqual(result.eligible.map((intent) => intent.id), ["10", "20"]);
  assert.deepEqual(result.scope, ["hub", "web"], "an intent from after the freeze waits for the next train");
  assert.deepEqual(result.stable.map((intent) => intent.id), ["25", "40"], "stables are offered oldest first, apart");
  assert.deepEqual(result.updates, []);
});

test("in-flight betas close on success, wait while deploying and reopen on failure", () => {
  const refs = [
    { ref: "refs/release-inflight/xmatrix-v0.16.1/1/hub", sha: OLD },
    { ref: "refs/release-inflight/xmatrix-v0.16.2/2/web", sha: OLD },
    { ref: "refs/release-inflight/xmatrix-v0.16.3/3/cli", sha: OLD },
    { ref: "refs/release-inflight/xmatrix-v0.16.4-beta.1/4/android", sha: OLD },
  ];
  const result = train({
    refs,
    tags: ["xmatrix-v0.16.1", "xmatrix-v0.16.2", "xmatrix-v0.16.3"],
    states: { "xmatrix-v0.16.1": "success", "xmatrix-v0.16.2": "active", "xmatrix-v0.16.3": "failed" },
  });
  assert.deepEqual(result.updates, [
    { delete: "refs/release-inflight/xmatrix-v0.16.1/1/hub" },
    { delete: "refs/release-inflight/xmatrix-v0.16.3/3/cli" },
    { create: "refs/release-intents/3/cli", sha: OLD },
    { delete: "refs/release-inflight/xmatrix-v0.16.4-beta.1/4/android" },
    { create: "refs/release-intents/4/android", sha: OLD },
  ]);
  assert.deepEqual(result.scope, ["cli", "android"], "a failed or never-tagged train's intents ride the next one");
});

test("a stable is never retried by a new train: untagged closes, a failed run waits for its own recovery", () => {
  const untagged = stableInflight("xmatrix-v1.1.0", "7", ["cli", "android"]);
  const failed = stableInflight("xmatrix-v1.2.0", "8", ["cli", "android", "ios"]);
  const result = train({
    refs: [{ ref: untagged, sha: BETA_COMMIT }, { ref: failed, sha: BETA_COMMIT }],
    tags: ["xmatrix-v1.2.0"],
    states: { "xmatrix-v1.2.0": "failed" },
  });
  assert.deepEqual(result.updates, [{ delete: untagged }], "nothing changed before the tag, so the decision ends");
  assert.deepEqual(result.pending.map((intent) => intent.ref), [failed]);
  assert.deepEqual(result.eligible, []);
  assert.deepEqual(result.stable, []);
});

test("a failed stable closes only when a later successful stable shipped every component it names", () => {
  const failed = stableInflight("xmatrix-v1.2.0", "8", ["cli", "android"]);
  const refs = [{ ref: failed, sha: BETA_COMMIT }];
  const base = { refs, tags: ["xmatrix-v1.2.0"], states: { "xmatrix-v1.2.0": "failed" } };
  const partial = train({ ...base, stables: [{ tag: "xmatrix-v1.3.0", scope: ["cli"] }] });
  assert.deepEqual(partial.pending.map((intent) => intent.ref), [failed], "a CLI-only stable leaves Android pending");
  const older = train({ ...base, stables: [{ tag: "xmatrix-v1.1.0", scope: ["cli", "android"] }] });
  assert.deepEqual(older.pending.map((intent) => intent.ref), [failed], "only a later stable can cover it");
  const covered = train({ ...base, stables: [{ tag: "xmatrix-v1.3.0", scope: ["cli", "desktop", "android"] }] });
  assert.deepEqual(covered.updates, [{ delete: failed }]);
  assert.deepEqual(covered.pending, []);
});

test("an in-flight ref without the stable suffix reconciles like a beta, even under a stable-form tag", () => {
  const legacy = "refs/release-inflight/xmatrix-v1.0.606/9/web";
  const result = train({ refs: [{ ref: legacy, sha: OLD }], tags: ["xmatrix-v1.0.606"],
    states: { "xmatrix-v1.0.606": "failed" } });
  assert.deepEqual(result.updates, [{ delete: legacy }, { create: "refs/release-intents/9/web", sha: OLD }]);
});

test("a half-finished move keeps the in-flight copy only", () => {
  const result = train({ refs: [
    { ref: "refs/release-intents/5/hub", sha: OLD },
    { ref: "refs/release-inflight/xmatrix-v0.16.9/5/hub", sha: OLD },
  ], tags: ["xmatrix-v0.16.9"], states: { "xmatrix-v0.16.9": "active" } });
  assert.deepEqual(result.updates, [{ delete: "refs/release-intents/5/hub" }]);
  assert.deepEqual(result.eligible, []);
});

test("the rest of a request whose Hub is in flight stays open under the same id", () => {
  const result = train({ refs: [
    { ref: "refs/release-intents/5/web+cli", sha: OLD },
    { ref: "refs/release-inflight/xmatrix-v0.16.9/5/hub", sha: OLD },
  ], tags: ["xmatrix-v0.16.9"], states: { "xmatrix-v0.16.9": "active" } });
  assert.deepEqual(result.updates, []);
  assert.deepEqual(result.eligible.map((intent) => intent.ref), ["refs/release-intents/5/web+cli"]);
});

test("a train with fast server surfaces ships hub and web ahead of slow clients", () => {
  const intent = (id, ...scope) => ({ id, scope, sha: MAIN, ref: intentRef(id, scope) });
  const mixed = shipHubAlone([intent("10", "hub", "web", "cli"), intent("20", "cli", "desktop"), intent("30", "hub")]);
  assert.deepEqual(mixed.eligible.map(({ id, scope, rest }) => [id, scope, rest]),
    [["10", ["hub", "web"], ["cli"]], ["30", ["hub"], undefined]], "slow clients stay open for the next train while hub and web ride together");
  assert.equal(mixed.waiting, true);
  const webAndClients = shipHubAlone([intent("20", "cli", "desktop"), intent("40", "web")]);
  assert.deepEqual(webAndClients.eligible.map(({ id, scope, rest }) => [id, scope, rest]),
    [["40", ["web"], undefined]], "web-only beta ships ahead of slow client builds without waiting on hub");
  assert.equal(webAndClients.waiting, true);
  const webAndIos = shipHubAlone([intent("50", "ios"), intent("60", "web", "ios")]);
  assert.deepEqual(webAndIos.eligible.map(({ id, scope, rest }) => [id, scope, rest]),
    [["60", ["web"], ["ios"]]], "web splits cleanly ahead of ios simulator/TestFlight trains");
  assert.equal(webAndIos.waiting, true);
  for (const unchanged of [
    [intent("30", "hub")],
    [intent("40", "web")],
    [intent("10", "hub", "web")],
    [intent("30", "hub"), intent("40", "web")],
    [intent("20", "cli", "desktop"), intent("50", "ios")],
    [],
  ]) {
    assert.deepEqual(shipHubAlone(unchanged), { eligible: unchanged, waiting: false });
  }
});

test("a beta precedes the patch after the last stable unless main or an earlier beta plans higher", () => {
  assert.equal(nextBetaVersion({ tagNames: ["xmatrix-v1.0.605", "cli-v1.0.2"], mainVersion: "1.0.0" }), "1.0.606-beta.1");
  assert.equal(nextBetaVersion({
    tagNames: ["xmatrix-v1.0.605", "xmatrix-v1.0.606-beta.9", "xmatrix-v1.0.606-beta.10"], mainVersion: "1.0.0",
  }), "1.0.606-beta.11", "betas count numerically");
  assert.equal(nextBetaVersion({ tagNames: ["xmatrix-v1.0.605", "xmatrix-v1.0.606-beta.4", "xmatrix-v1.0.606"],
    mainVersion: "1.0.0" }), "1.0.607-beta.1", "a stable closes its betas");
  assert.equal(nextBetaVersion({ tagNames: ["xmatrix-v1.0.605"], mainVersion: "2.0.0" }), "2.0.0-beta.1");
  assert.equal(nextBetaVersion({ tagNames: ["xmatrix-v1.0.605", "xmatrix-v2.0.0-beta.2"], mainVersion: "1.0.0" }),
    "2.0.0-beta.3");
  assert.equal(nextBetaVersion({ tagNames: [], mainVersion: undefined }), "0.0.1-beta.1");
});

test("a stable is the last stable raised by the chosen bump, reaching its beta and above every release", () => {
  assert.equal(bumpVersion("1.0.605", "patch"), "1.0.606");
  assert.equal(bumpVersion("1.9.605", "minor"), "1.10.0");
  assert.equal(bumpVersion("1.9.605", "major"), "2.0.0");
  const tagNames = ["xmatrix-v1.0.605", "xmatrix-v1.0.606-beta.3", "xmatrix-v1.0.606-beta.7"];
  assert.equal(stableVersion({ tagNames, candidate: "xmatrix-v1.0.606-beta.3", bump: "patch" }), "1.0.606");
  assert.equal(stableVersion({ tagNames, candidate: "xmatrix-v1.0.606-beta.3", bump: "minor" }), "1.1.0");
  assert.equal(stableVersion({ tagNames, candidate: "xmatrix-v1.0.606-beta.3", bump: "major" }), "2.0.0");
  const planned = ["xmatrix-v1.0.605", "xmatrix-v1.1.0-beta.2"];
  assert.throws(() => stableVersion({ tagNames: planned, candidate: "xmatrix-v1.1.0-beta.2", bump: "patch" }),
    /does not reach xmatrix-v1\.1\.0-beta\.2; choose a larger bump/u);
  assert.equal(stableVersion({ tagNames: planned, candidate: "xmatrix-v1.1.0-beta.2", bump: "minor" }), "1.1.0");
  const moved = ["xmatrix-v1.0.605", "xmatrix-v1.0.606", "xmatrix-v1.1.0-beta.1", "xmatrix-v1.0.606-beta.4"];
  assert.throws(() => stableVersion({ tagNames: moved, candidate: "xmatrix-v1.0.606-beta.4", bump: "patch" }),
    /must be newer than every release, and 1\.1\.0-beta\.1 exists/u);
});

test("planner GitHub reads retry network failures and 5xx, not client errors", async () => {
  const realFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async (_url, options) => {
      assert.equal(options.headers["cache-control"], "no-cache");
      assert.equal(options.cache, "no-store");
      assert.ok(options.signal instanceof AbortSignal);
      calls += 1;
      if (calls === 1) throw new TypeError("fetch failed");
      if (calls === 2) return new Response("", { status: 502 });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };
    assert.deepEqual(await api("/x", "token", { delayMs: 1 }), { ok: true });
    assert.equal(calls, 3);

    calls = 0;
    globalThis.fetch = async () => { calls += 1; return new Response("", { status: 404 }); };
    await assert.rejects(api("/x", "token", { delayMs: 1 }), /GitHub .*\/x: 404/);
    assert.equal(calls, 1);

    calls = 0;
    globalThis.fetch = async () => { calls += 1; throw new TypeError("fetch failed"); };
    await assert.rejects(api("/x", "token", { attempts: 3, delayMs: 1 }), /GitHub .*\/x: fetch failed/);
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// checkStable reads real tags, release commits and ancestry, so it runs on a
// repository shaped like the release history: main revisions, each release a
// stamped child commit, tagged with the facts its train records.
function releaseRepository() {
  const directory = mkdtempSync(path.join(tmpdir(), "xmatrix-release-train-"));
  const origin = path.join(directory, "origin.git");
  const root = path.join(directory, "work");
  const run = (args, cwd = root) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  execFileSync("git", ["init", "--quiet", "--bare", origin]);
  execFileSync("git", ["init", "--quiet", "-b", "main", root]);
  run(["config", "user.name", "Test"]);
  run(["config", "user.email", "test@example.com"]);
  run(["remote", "add", "origin", origin]);
  const commitMain = (label) => {
    writeFileSync(path.join(root, "version.json"), `${JSON.stringify({ version: "1.0.0" }, null, 2)}\n`);
    writeFileSync(path.join(root, "work.txt"), `${label}\n`);
    run(["add", "."]);
    run(["commit", "--quiet", "-m", label]);
    return run(["rev-parse", "HEAD"]);
  };
  const release = (source, version, fields) => {
    run(["checkout", "--quiet", "--detach", source]);
    writeFileSync(path.join(root, "version.json"), `${JSON.stringify({ version }, null, 2)}\n`);
    run(["commit", "--quiet", "--all", "-m", `Release ${version}`]);
    const commit = run(["rev-parse", "HEAD"]);
    const tag = fields.wave && Number(fields.wave) > 1 ? `xmatrix-v${version}+wave.${fields.wave}` : `xmatrix-v${version}`;
    const message = [`xMatrix production ${tag}`, "", ...Object.entries(fields).map(([key, value]) => `${key}: ${value}`)];
    run(["tag", "--annotate", "--message", message.join("\n"), tag, commit]);
    run(["push", "--quiet", "origin", `refs/tags/${tag}`]);
    run(["checkout", "--quiet", "main"]);
    return commit;
  };
  // The real planner CLI, from the train's revision, with only GitHub's HTTP
  // transport (and whatever else `preload` sets) replaced.
  const plan = (source, preload, args = ["plan"]) => {
    const file = path.join(directory, "github.mjs");
    writeFileSync(file, preload);
    return spawnSync(process.execPath,
      ["--import", pathToFileURL(file).href, fileURLToPath(new URL("./release-train.mjs", import.meta.url)), ...args], {
        cwd: root, encoding: "utf8", timeout: 15_000,
        env: { ...process.env, GITHUB_REPOSITORY: "test/repo", GITHUB_TOKEN: "test-token",
          GITHUB_REF: "refs/heads/main", GITHUB_SHA: source, GITHUB_RUN_ID: "1234", GITHUB_OUTPUT: "" },
      });
  };
  const remoteIntents = () => run(["ls-remote", "origin", "refs/release-intents/*", "refs/release-inflight/*"]);
  return {
    directory, root, commitMain, release, plan, remoteIntents,
    pushRefs: (...refspecs) => run(["push", "origin", ...refspecs]),
    push: () => run(["push", "--quiet", "origin", "main"]),
  };
}

test("the Channel probe resolves the Web wave for a version even when CLI shipped first", t => {
  const repo = releaseRepository();
  t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
  const cli = repo.commitMain("CLI");
  repo.release(cli, "1.2.3", { channel: "stable", scope: "cli" });
  const checkout = path.join(repo.directory, "probe");
  execFileSync("git", ["clone", "-q", "--no-checkout", path.join(repo.directory, "origin.git"), checkout]);
  assert.throws(() => webReleaseCommit("1.2.3", checkout), /exactly one Web/u);

  const source = repo.commitMain("Web");
  const web = repo.release(source, "1.2.3", { channel: "stable", scope: "web", wave: 2 });
  repo.release(repo.commitMain("Mobile"), "1.2.3", { channel: "stable", scope: "android", wave: 3 });
  assert.equal(webReleaseCommit("1.2.3", checkout), web);
  const beta = repo.release(source, "1.2.4-beta.1", { channel: "beta", scope: "hub,web" });
  assert.equal(webReleaseCommit("1.2.4-beta.1", checkout), beta);

  repo.release(repo.commitMain("Ambiguous"), "1.2.3", { channel: "stable", scope: "web", wave: 4 });
  assert.throws(() => webReleaseCommit("1.2.3", checkout), /exactly one Web/u);
});

/** Runs each case in a temporary release repository of its own. */
async function eachInRepository(t, cases, body) {
  for (const scenario of cases) {
    await t.test(scenario.name, () => {
      const repo = releaseRepository();
      t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
      body(scenario, repo);
    });
  }
}

test("a train planned while a client release runs ships the non-overlapping intent and leaves the blocked client open", async (t) => {
  const cases = [
    { name: "client release active", status: "in_progress", ships: "android", open: true },
    { name: "client release finished", status: "completed", ships: "cli,android", open: false },
    // A list that still shows a finished release running would leave the CLI
    // intent open with nothing left to wake the train.
    { name: "a stale list shows it running", status: "in_progress", current: "completed", ships: "cli,android", open: false },
  ];
  await eachInRepository(t, cases, (scenario, repo) => {
    const source = repo.commitMain("client changes");
    repo.release(source, "1.0.1-beta.1", { scope: "cli", source, channel: "beta" });
    repo.push();
    repo.pushRefs(`${source}:${intentRef("50", ["android"])}`, `${source}:${intentRef("60", ["cli"])}`);
    // The only GitHub reads are the list of Production Release runs, one on
    // the client tag, still running or finished, and that run read again.
    const result = repo.plan(source, `
      const run = { id: 30, status: ${JSON.stringify(scenario.status)}, conclusion: null,
        event: "workflow_dispatch", head_branch: "xmatrix-v1.0.1-beta.1", run_started_at: new Date().toISOString() };
      const current = { ...run, status: ${JSON.stringify(scenario.current ?? scenario.status)} };
      globalThis.fetch = async (url) => new Response(JSON.stringify(
        new URL(url).pathname.endsWith("/actions/runs/30") ? current : { workflow_runs: [run] }));
    `);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, new RegExp(`^scope=${scenario.ships}$`, "mu"));
    const refs = repo.remoteIntents();
    assert.ok(refs.includes("refs/release-inflight/xmatrix-v1.0.1-beta.2/50/android"), refs);
    assert.equal(refs.includes(intentRef("60", ["cli"])), scenario.open, refs);
    assert.equal(refs.includes("refs/release-inflight/xmatrix-v1.0.1-beta.2/60/cli"), !scenario.open, refs);
  });
});

test("a planned train ships fast server surfaces ahead of slow clients and wakes the train for them", async (t) => {
  const cases = [
    {
      name: "Hub, Web and CLI beside CLI",
      intents: [["50", ["hub", "web", "cli"]], ["60", ["cli"]]],
      expectedScope: "hub,web",
      expectedRefs: (tag) => [intentRef("50", ["cli"]), intentRef("60", ["cli"]), `refs/release-inflight/${tag}/50/hub+web`],
    },
    {
      name: "Web beside iOS without Hub",
      intents: [["50", ["web"]], ["60", ["ios"]]],
      expectedScope: "web",
      expectedRefs: (tag) => [intentRef("60", ["ios"]), `refs/release-inflight/${tag}/50/web`],
    },
  ];
  await eachInRepository(t, cases, (scenario, repo) => {
    const source = repo.commitMain("service and client changes");
    repo.push();
    repo.pushRefs(...scenario.intents.map(([id, scope]) => `${source}:${intentRef(id, scope)}`));
    const result = repo.plan(source, `
      globalThis.fetch = async () => new Response(JSON.stringify({ workflow_runs: [] }));
    `);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, new RegExp(`^scope=${scenario.expectedScope}$`, "mu"));
    assert.match(result.stdout, /^betas_waiting=true$/mu);
    const tag = /^tag=(.+)$/mu.exec(result.stdout)[1];
    const refs = repo.remoteIntents().trim().split("\n").map((line) => line.split("\t")[1]).toSorted();
    assert.deepEqual(refs, scenario.expectedRefs(tag).toSorted());
  });
});

test("a train frozen before the stable notes leaves the checked request for a later train", (t) => {
  const repo = releaseRepository();
  t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
  const source = repo.commitMain("candidate");
  const candidate = "xmatrix-v1.0.1-beta.1";
  const beta = repo.release(source, "1.0.1-beta.1", { scope: "web", source, channel: "beta" });
  mkdirSync(path.join(repo.root, "docs/releases/1.0.1"), { recursive: true });
  writeFileSync(path.join(repo.root, "docs/releases/1.0.1/web.md"), "- Updated Web.\n");
  const checked = repo.commitMain("release notes");
  repo.push();
  const evidence = `globalThis.fetch = async () => Response.json({ workflow_runs: [{
    id: 20, status: "completed", conclusion: "success", event: "workflow_dispatch", head_branch: "${candidate}"
  }] });`;
  const request = repo.plan(checked, evidence, ["intent", "77", "stable", "web", candidate, "patch"]);
  assert.equal(request.status, 0, request.stderr);
  const ref = /^ref=(.+)$/mu.exec(request.stdout)[1];
  repo.pushRefs(`${beta}:${ref}`);
  const older = repo.plan(source, evidence);
  assert.equal(older.status, 0, older.stderr);
  assert.equal(repo.remoteIntents(), `${beta}\t${ref}`, older.stdout);
  const next = repo.commitMain("later unrelated change");
  repo.push();
  const newer = repo.plan(next, evidence);
  assert.equal(newer.status, 0, newer.stderr);
  assert.match(newer.stdout, /tag=xmatrix-v1\.0\.1$/mu);
  assert.ok(newer.stdout.includes("source_sha=" + source));
  assert.ok(repo.remoteIntents().startsWith(`${beta}\trefs/release-inflight/xmatrix-v1.0.1/77/web/`));
});

test("the train distinguishes unavailable production evidence from a failed candidate", async (t) => {
  const successful = {
    id: 20,
    status: "completed",
    conclusion: "success",
    head_branch: "xmatrix-v1.0.1-beta.1",
    event: "workflow_dispatch",
  };
  const cases = [
    { name: "missing then visible", responses: [[], [successful]], ships: true, reads: 2 },
    {
      name: "ignores null or unrelated head_branch and non-dispatch events",
      responses: [
        [
          { id: 19, status: "completed", conclusion: "success", head_branch: null, event: "workflow_dispatch" },
          { id: 22, status: "completed", conclusion: "success", head_branch: "xmatrix-v1.0.1-beta.2", event: "workflow_dispatch" },
          { ...successful, id: 23, event: "push" },
        ],
        [successful],
      ],
      ships: true,
      reads: 2,
    },
    { name: "still missing", responses: [[]], reads: 120 },
    { name: "evidence deadline", responses: [[]], advanceMs: 600_000, reads: 1 },
    { name: "still active", responses: [[{ ...successful, status: "in_progress", conclusion: null }]], reads: 1 },
    { name: "API denied", responses: [403], reads: 1 },
    { name: "API unavailable", responses: [502], reads: 5 },
    // A refused stable falls through to the beta, whose plan also lists the
    // releases still running (none here) before it ships.
    { name: "latest run failed", responses: [[successful, { ...successful, id: 21, conclusion: "failure" }]],
      invalid: true, reads: 2 },
  ];
  await eachInRepository(t, cases, (scenario, repo) => {
    mkdirSync(path.join(repo.root, "docs/releases/1.0.1"), { recursive: true });
    writeFileSync(path.join(repo.root, "docs/releases/1.0.1/web.md"), "- User-facing fixes.\n");
    const source = repo.commitMain("candidate");
    const candidate = "xmatrix-v1.0.1-beta.1";
    const beta = repo.release(source, "1.0.1-beta.1", { scope: "hub,web", source, channel: "beta" });
    repo.push();
    const stableRef = intentRef("77", ["web"], { candidate, bump: "patch" });
    const betaRef = intentRef("88", ["hub"]);
    repo.pushRefs(`${beta}:${stableRef}`, `${source}:${betaRef}`);
    const callsFile = path.join(repo.directory, "reads.json");
    // Only the HTTP transport and clock are replaced; the real CLI reconciles
    // actual remote refs, verifies tags/notes/ancestry and claims the version.
    const result = repo.plan(source, `
      import { writeFileSync } from "node:fs";
      const responses = ${JSON.stringify(scenario.responses)};
      let reads = 0;
      const now = Date.now;
      let elapsed = 0;
      Date.now = () => now() + elapsed;
      globalThis.setTimeout = (callback) => { elapsed += ${scenario.advanceMs ?? 0}; queueMicrotask(callback); };
      globalThis.fetch = async (url) => {
        const parsed = new URL(url);
        if (parsed.pathname.endsWith("/production-release.yml/runs")) {
          if (parsed.searchParams.has("branch") || parsed.searchParams.has("event") || parsed.searchParams.has("head_sha")) {
            throw new Error("unexpected lagging filter on production-release.yml/runs: " + parsed.search);
          }
        }
        const reply = responses[Math.min(reads++, responses.length - 1)];
        return typeof reply === "number"
          ? new Response("", { status: reply })
          : new Response(JSON.stringify({ workflow_runs: reply }));
      };
      process.on("exit", () => writeFileSync(${JSON.stringify(callsFile)}, JSON.stringify(reads)));
    `);
    assert.equal(result.status, scenario.ships || scenario.invalid ? 0 : 1, result.stderr + result.stdout);
    const refs = repo.remoteIntents();
    assert.equal(refs.includes(betaRef), !scenario.invalid, "only a definitive refusal may fall through to a beta");
    assert.equal(refs.includes(stableRef), !scenario.ships && !scenario.invalid,
      "unavailable evidence cannot delete the stable decision");
    assert.equal(refs.includes("refs/release-inflight/xmatrix-v1.0.1/77/web/patch/" + candidate), Boolean(scenario.ships));
    assert.equal(JSON.parse(readFileSync(callsFile, "utf8")), scenario.reads);
  });
});

test("a stable ships only a delivered beta that covers its clients and moves no stable source back", async (t) => {
  const repo = releaseRepository();
  t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
  const first = repo.commitMain("first");
  repo.release(first, "1.0.605", {});
  mkdirSync(path.join(repo.root, "docs/releases/1.1.0"), { recursive: true });
  writeFileSync(path.join(repo.root, "docs/releases/1.1.0/cli.md"), "- New user-facing features.\n");
  const second = repo.commitMain("second");
  const oldBeta = repo.release(first, "1.0.606-beta.1", { scope: "hub,web,cli", source: first });
  const beta = repo.release(second, "1.0.606-beta.2", { scope: "hub,web,cli,android", source: second });
  repo.push();
  const tagNames = ["xmatrix-v1.0.605", "xmatrix-v1.0.606-beta.1", "xmatrix-v1.0.606-beta.2"];
  const states = { "xmatrix-v1.0.606-beta.1": "success", "xmatrix-v1.0.606-beta.2": "success" };
  const context = { tagNames, requestRef: "refs/heads/main", mainSha: second, productionState: async (tag) => states[tag] ?? "none" };
  const check = (intent) => checkStable(repo.root, { bump: "minor", scope: ["cli"], ...intent }, context);

  assert.deepEqual(await check({ candidate: "xmatrix-v1.0.606-beta.2", sha: beta }),
    { version: "1.1.0", wave: 1, tag: "xmatrix-v1.1.0", sourceSha: second, commit: beta, iosReleaseType: "AFTER_APPROVAL" });
  // Authored release notes on main can promote an already-verified earlier beta without rebuilding clients.
  assert.deepEqual(await check({ candidate: "xmatrix-v1.0.606-beta.1", sha: oldBeta }),
    { version: "1.1.0", wave: 1, tag: "xmatrix-v1.1.0", sourceSha: first, commit: oldBeta, iosReleaseType: "AFTER_APPROVAL" });
  // The old workflow cannot deploy from beta after the default branch rename.
  const renamed = { ...context, requestRef: "refs/heads/beta" };
  await assert.rejects(checkStable(repo.root, { candidate: tagNames[2], scope: ["cli"] },
    { ...context, requestRef: undefined }), /invalid development ref/u);
  const nextIntent = { candidate: "xmatrix-v1.0.606-beta.3", bump: "minor", scope: ["cli"] };
  await assert.rejects(checkStable(repo.root, { ...nextIntent, candidate: tagNames[2] }, renamed), /different development branch/u);
  repo.release(second, "1.0.606-beta.3", { scope: "cli", source: second, request_ref: renamed.requestRef });
  states[nextIntent.candidate] = "success";
  const after = [...tagNames, nextIntent.candidate];
  assert.equal((await checkStable(repo.root, nextIntent, { ...renamed, tagNames: after })).sourceSha, second);
  await assert.rejects(checkStable(repo.root, nextIntent, { ...context, tagNames: after }), /different development branch/u);
  // Missing notes for the target version on main still blocks promotion.
  await assert.rejects(check({ candidate: "xmatrix-v1.0.606-beta.2", bump: "major" }), /Missing release notes/u);
  await assert.rejects(check({ candidate: "xmatrix-v1.0.606-beta.2", scope: ["cli", "ios"] }),
    /did not ship ios; verify a beta that did/u);
  await assert.rejects(check({ candidate: "xmatrix-v1.0.606-beta.2", sha: oldBeta }), /no longer points at/u);
  states["xmatrix-v1.0.606-beta.2"] = "failed";
  await assert.rejects(check({ candidate: "xmatrix-v1.0.606-beta.2" }), /Production Release is failed, not success/u);
  await assert.rejects(check({ candidate: "xmatrix-v1.0.605" }), /not a published beta tag/u);

  // Once 1.1.0 shipped from the second revision, the older beta can never become a newer stable.
  repo.release(second, "1.1.0", { scope: "cli", source: second, channel: "stable" });
  await assert.rejects(checkStable(repo.root, { candidate: "xmatrix-v1.0.606-beta.1", bump: "major", scope: ["cli"] },
    { ...context, tagNames: [...tagNames, "xmatrix-v1.1.0"] }), /does not contain .*the source of stable 1\.1\.0; a stable never moves back/u);
});

test("a queued decision cannot silently move to a different stable version or wave", async (t) => {
  const repo = releaseRepository();
  t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
  for (const version of ["1.0.1", "1.0.2"]) {
    const dir = path.join(repo.root, "docs/releases", version);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "web.md"), "- Updated editor.\n");
  }
  const source = repo.commitMain("same source before and after an independent release");
  const candidate = "xmatrix-v1.0.2-beta.1";
  const baseline = "xmatrix-v1.0.1";
  repo.release(source, "1.0.1", { scope: "cli", source, channel: "stable" });
  const beta = repo.release(source, "1.0.2-beta.1", { scope: "web", source, channel: "beta" });
  repo.push();
  const evidence = `
    globalThis.fetch = async () => new Response(JSON.stringify({ workflow_runs:
      ["${candidate}", "${baseline}"].map((head_branch, id) => ({
        head_branch, id, event: "workflow_dispatch", status: "completed", conclusion: "success",
      }))
    }));`;
  const intent = repo.plan(source, evidence, ["intent", "81", "stable", "web", candidate, "same"]);
  assert.equal(intent.status, 0, intent.stderr);
  const ref = /^ref=(.+)$/mu.exec(intent.stdout)[1];
  assert.equal(parseIntentRef(ref, beta).stable.baseline, baseline);
  repo.pushRefs(`${beta}:${ref}`);
  repo.release(source, "1.0.1", { scope: "android", source, channel: "stable", wave: 2 });
  const stale = repo.plan(source, evidence);
  assert.equal(stale.status, 0, stale.stderr);
  assert.match(stale.stdout, /stable baseline changed from xmatrix-v1\.0\.1 to xmatrix-v1\.0\.1\+wave\.2/u);
  assert.equal(repo.remoteIntents(), "", "a stale decision cannot claim the next wave");
  repo.release(source, "1.0.2", { scope: "android", source, channel: "stable" });
  await assert.rejects(checkStable(repo.root, { candidate, bump: "same", scope: ["web"], baseline }, {
    tagNames: [baseline, candidate, "xmatrix-v1.0.2"], requestRef: "refs/heads/main", mainSha: source, productionState: async () => "success",
  }), /stable baseline changed/u);
});

test("multi-wave stable ships disjoint components under the same X.Y.Z, allows later betas, and forbids component reuse", async (t) => {
  const repo = releaseRepository();
  t.after(() => rmSync(repo.directory, { recursive: true, force: true }));
  const base = repo.commitMain("base");
  repo.release(base, "4.16.0", { scope: "web,cli", source: base, channel: "stable" });
  const shellBeta = repo.release(base, "4.16.1-beta.534", { scope: "android,ios", source: base, channel: "beta" });

  // Author 5.0.0 notes on main AFTER shellBeta was built: wave 1 promotes shellBeta without rebuilding native apps.
  mkdirSync(path.join(repo.root, "docs/releases/5.0.0"), { recursive: true });
  writeFileSync(path.join(repo.root, "docs/releases/5.0.0/summary.md"), "Live documents unified.\n");
  const mainWithNotes = repo.commitMain("add 5.0.0 notes");
  repo.push();

  const states = { "xmatrix-v4.16.1-beta.534": "success" };
  const productionState = async (tag) => states[tag] ?? "none";
  const wave1 = await checkStable(
    repo.root,
    { candidate: "xmatrix-v4.16.1-beta.534", bump: "major", scope: ["android", "ios"], iosReleaseType: "MANUAL" },
    { tagNames: ["xmatrix-v4.16.0", "xmatrix-v4.16.1-beta.534"], requestRef: "refs/heads/main", mainSha: mainWithNotes, productionState },
  );
  assert.deepEqual(wave1, {
    version: "5.0.0",
    wave: 1,
    tag: "xmatrix-v5.0.0",
    sourceSha: base,
    commit: shellBeta,
    iosReleaseType: "MANUAL",
  });

  // Publish wave 1 (android,ios) as xmatrix-v5.0.0, then land more work and ship 5.0.1-beta.1 for web,cli,desktop.
  repo.release(base, "5.0.0", { scope: "android,ios", source: base, channel: "stable" });
  const polishedMain = repo.commitMain("5.0 polish");
  const webBeta = repo.release(polishedMain, "5.0.1-beta.1", { scope: "web,cli,desktop", source: polishedMain, channel: "beta" });
  repo.push();
  states["xmatrix-v5.0.1-beta.1"] = "success";
  const tagsAfterWave1 = ["xmatrix-v4.16.0", "xmatrix-v4.16.1-beta.534", "xmatrix-v5.0.0", "xmatrix-v5.0.1-beta.1"];

  // Wave 2 completes 5.0.0 with the remaining components from the newer 5.0.1-beta.1 candidate.
  const wave2 = await checkStable(
    repo.root,
    { candidate: "xmatrix-v5.0.1-beta.1", bump: "same", scope: ["web", "cli", "desktop"] },
    { tagNames: tagsAfterWave1, requestRef: "refs/heads/main", mainSha: polishedMain, productionState },
  );
  assert.deepEqual(wave2, {
    version: "5.0.0",
    wave: 2,
    tag: "xmatrix-v5.0.0+wave.2",
    sourceSha: polishedMain,
    commit: webBeta,
    iosReleaseType: "AFTER_APPROVAL",
  });

  // Attempting to ship an already-shipped component (ios or android) in 5.0.0 again is refused.
  await assert.rejects(
    checkStable(
      repo.root,
      { candidate: "xmatrix-v4.16.1-beta.534", bump: "same", scope: ["ios"] },
      { tagNames: tagsAfterWave1, requestRef: "refs/heads/main", mainSha: polishedMain, productionState },
    ),
    /Stable 5\.0\.0 already includes ios; bump patch, minor or major to ship them again/u,
  );

  // If wave 2 failed before publishing, its immutable tag stays consumed, and bump=same retries those
  // components as wave 3 without weakening per-component immutability for succeeded waves.
  repo.release(polishedMain, "5.0.0", { scope: "web,cli,desktop", source: polishedMain, channel: "stable", wave: 2 });
  const retryMain = repo.commitMain("fix wave deploy");
  const retryBeta = repo.release(retryMain, "5.0.1-beta.2", { scope: "web,cli,desktop", source: retryMain, channel: "beta" });
  repo.push();
  states["xmatrix-v5.0.0"] = "success";
  states["xmatrix-v5.0.0+wave.2"] = "failed";
  states["xmatrix-v5.0.1-beta.2"] = "success";
  const tagsAfterFailedWave2 = [...tagsAfterWave1, "xmatrix-v5.0.0+wave.2", "xmatrix-v5.0.1-beta.2"];
  const wave3 = await checkStable(
    repo.root,
    { candidate: "xmatrix-v5.0.1-beta.2", bump: "same", scope: ["web", "cli", "desktop"] },
    { tagNames: tagsAfterFailedWave2, requestRef: "refs/heads/main", mainSha: retryMain, productionState },
  );
  assert.deepEqual(wave3, {
    version: "5.0.0",
    wave: 3,
    tag: "xmatrix-v5.0.0+wave.3",
    sourceSha: retryMain,
    commit: retryBeta,
    iosReleaseType: "AFTER_APPROVAL",
  });
});
