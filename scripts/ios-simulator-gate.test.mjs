import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parse } from "yaml";

const root = new URL("../", import.meta.url);
const readYaml = (file) => parse(readFileSync(new URL(file, root), "utf8"));
const request = readYaml(".github/workflows/production-release-request.yml");

// This release boundary used to name a model on OS=latest, even when the runner
// only had an older compatible runtime. Exercise the actual gate with simctl's
// external inventory; existing authorization tests do not execute this gate.
function runGate(t, devices, buildStatus = 0) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ios-simulator-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const invocation = path.join(dir, "xcodebuild.json");
  writeFileSync(path.join(dir, "devices.json"), JSON.stringify({ devices }));
  writeFileSync(path.join(dir, "xcrun"), '#!/bin/sh\ncat "$SIMULATOR_FIXTURE"\n', { mode: 0o755 });
  writeFileSync(path.join(dir, "xcodebuild"), `#!/usr/bin/env node
import { writeFileSync } from "node:fs";
writeFileSync(process.env.BUILD_INVOCATION, JSON.stringify(process.argv.slice(2)));
process.exit(Number(process.env.BUILD_STATUS));
`, { mode: 0o755 });
  const steps = request.jobs.ios.steps.flatMap((step) => step.uses?.startsWith("./")
    ? readYaml(`${step.uses}/action.yml`).runs.steps : [step]);
  const build = steps.find((step) => step.name?.startsWith("Build and test"));
  assert.equal(typeof build?.run, "string");
  const result = spawnSync("bash", ["-e", "-o", "pipefail", "-c", build.run], {
    encoding: "utf8", timeout: 10_000,
    env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH}`,
      SIMULATOR_FIXTURE: path.join(dir, "devices.json"), BUILD_INVOCATION: invocation,
      BUILD_STATUS: String(buildStatus) },
  });
  return { ...result, args: (() => {
    try { return JSON.parse(readFileSync(invocation, "utf8")); }
    catch (error) { if (error.code === "ENOENT") return null; throw error; }
  })() };
}

const device = (name, udid) => ({ name, udid, isAvailable: true });
const compatible = { "com.apple.CoreSimulator.SimRuntime.iOS-26-4": [device("iPhone 16", "installed-iphone")] };

test("release gate selects the newest installed iOS 26+ iPhone and falls back across runtimes", (t) => {
  const newest = runGate(t, {
    "com.apple.CoreSimulator.SimRuntime.iOS-27-0": [device("iPhone 18 Pro", "ios-27-iphone")],
    "com.apple.CoreSimulator.SimRuntime.iOS-26-6": [device("iPad Pro", "not-an-iphone")],
    ...compatible,
  });
  assert.equal(newest.status, 0, newest.stderr);
  assert.deepEqual(newest.args, ["-project", "apps/ios/xMatrix.xcodeproj", "-scheme", "xMatrix",
    "-destination", "platform=iOS Simulator,id=ios-27-iphone", "CODE_SIGNING_ALLOWED=NO", "test"]);

  const fallback = runGate(t, {
    "com.apple.CoreSimulator.SimRuntime.iOS-27-0": [device("iPad Air", "not-an-iphone")],
    "com.apple.CoreSimulator.SimRuntime.iOS-26-6": [],
    ...compatible,
  });
  assert.equal(fallback.status, 0, fallback.stderr);
  assert.deepEqual(fallback.args, ["-project", "apps/ios/xMatrix.xcodeproj", "-scheme", "xMatrix",
    "-destination", "platform=iOS Simulator,id=installed-iphone", "CODE_SIGNING_ALLOWED=NO", "test"]);
});

test("release simulator gate fails closed without a compatible iPhone and propagates test failures", (t) => {
  const missing = runGate(t, { "com.apple.CoreSimulator.SimRuntime.iOS-25-0": [device("iPhone 16", "old-ios")] });
  assert.notEqual(missing.status, 0);
  assert.equal(missing.args, null);
  assert.match(missing.stderr, /No iPhone simulator on an iOS 26\+ runtime/u);
  assert.equal(runGate(t, compatible, 65).status, 65);
});

test("PR CI exercises the same simulator gate and production keeps its exact revision and prerequisites", () => {
  const pr = readYaml(".github/workflows/ios-ci.yml");
  const action = request.jobs.ios.steps.find((step) => step.uses?.startsWith("./")).uses;
  assert.ok(pr.jobs.test.steps.some((step) => step.uses === action));
  assert.ok(pr.on.pull_request.paths.includes(`${action.slice(2)}/**`));
  const checkout = request.jobs.ios.steps.find((step) => step.uses?.startsWith("actions/checkout@"));
  assert.equal(checkout.with.ref, "${{ needs.plan.outputs.deploy_sha }}");
  const gates = request.jobs.gates;
  assert.ok(gates.needs.includes("ios"));
  const needs = {
    plan: { result: "success", outputs: { scope: "web,ios", channel: "beta" } },
    ci: { result: "success" },
    ios: { result: "success" },
    web_channel_perf: { result: "success" },
    codeql: { result: "success" },
  };
  const evaluate = (expression) => new Function("needs", "always", "contains", "format", `return (${expression});`)(
    needs, () => true, (value, part) => value.includes(part), (_, scope) => `,${scope},`,
  );
  for (const channel of ["beta", "stable"]) {
    needs.plan.outputs.channel = channel;
    needs.web_channel_perf.result = channel === "beta" ? "success" : "skipped";
    assert.equal(evaluate(request.jobs.ios.if), true, channel);
    needs.ios.result = "success";
    assert.equal(evaluate(gates.if), true, channel);
    for (const result of ["failure", "skipped", "cancelled"]) {
      needs.ios.result = result;
      assert.equal(evaluate(gates.if), false, `${channel}: ${result}`);
    }
  }
  needs.plan.outputs.scope = "web";
  needs.plan.outputs.channel = "stable";
  needs.ios.result = "skipped";
  needs.web_channel_perf.result = "skipped";
  assert.equal(evaluate(request.jobs.ios.if), false);
  assert.equal(evaluate(gates.if), true);
});

test("the train's gates are CI, the iOS simulator, and beta Web channel performance; code scanning is not among them", () => {
  assert.deepEqual(request.jobs.gates.needs, ["plan", "ci", "ios", "web_channel_perf"]);
  assert.equal(request.jobs.codeql, undefined);
  assert.doesNotMatch(request.jobs.gates.if, /codeql/u);
});

test("iOS targets enforce Swift 6 strict concurrency and ban selector-based NotificationCenter observers", () => {
  const pbxproj = readFileSync(new URL("apps/ios/xMatrix.xcodeproj/project.pbxproj", root), "utf8");
  const swiftVersions = [...pbxproj.matchAll(/SWIFT_VERSION\s*=\s*([0-9.]+)\s*;/gu)].map((match) => match[1]);
  assert.ok(swiftVersions.length >= 4, "expected Debug/Release SWIFT_VERSION entries for app and test targets");
  for (const version of swiftVersions) {
    assert.equal(version, "6.0", `expected Swift 6 language mode for strict concurrency, found ${version}`);
  }

  const iosDir = new URL("apps/ios/xMatrix/", root);
  const swiftFiles = readdirSync(iosDir).filter((name) => name.endsWith(".swift"));
  assert.ok(swiftFiles.length > 0);
  for (const file of swiftFiles) {
    const source = readFileSync(new URL(file, iosDir), "utf8");
    assert.doesNotMatch(
      source,
      /addObserver\s*\([\s\S]{0,200}selector\s*:/u,
      `${file} must not use selector-based NotificationCenter.addObserver (use observeOnMainActor / observeThermalAndPowerState)`
    );
    assert.doesNotMatch(
      source,
      /nonisolated\s+func\s+userNotificationCenter[\s\S]{0,240}\)\s*async\b/u,
      `${file} must implement UNUserNotificationCenterDelegate with synchronous main-thread completion handlers rather than nonisolated async bridges`
    );
    if (file !== "MobileTabBarView.swift") {
      assert.doesNotMatch(
        source,
        /thermalStateDidChangeNotification|NSProcessInfoPowerStateDidChange/u,
        `${file} must observe thermal/power state only through NotificationCenter.observeThermalAndPowerState`
      );
    }
  }
});
