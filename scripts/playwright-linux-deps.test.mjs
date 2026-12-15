import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  downloadPlaywrightPackages,
  installHostedWebKitDeps,
  parseMissingPackages,
  playwrightLinuxLibraryPath,
} from "./playwright-linux-deps.mjs";

test("parseMissingPackages reads Playwright's dry-run package report", () => {
  const output = [
    "Missing system dependencies (3):",
    "  libnspr4",
    "  libnss3",
    "  libx11-6",
    "",
    "Chromium 142.0 (playwright build v1228)",
  ].join("\n");

  assert.deepEqual(parseMissingPackages(output), ["libnspr4", "libnss3", "libx11-6"]);
});

test("parseMissingPackages leaves successful dry runs empty", () => {
  assert.deepEqual(parseMissingPackages("All system dependencies are installed.\n"), []);
});

test("playwrightLinuxLibraryPath preserves the inherited loader path", () => {
  const value = playwrightLinuxLibraryPath("/tmp/playwright-deps", "/existing/libs");
  const entries = value.split(path.delimiter);

  assert.equal(entries.at(-1), "/existing/libs");
  assert.ok(entries.some((entry) => entry.endsWith(path.join("current", "usr", "lib"))));
});

test("a retired Ubuntu package triggers one private index refresh and a clean download", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "playwright-apt-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const calls = [];
  const result = await downloadPlaywrightPackages(dir, ["liba", "libb"], (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    return calls.length === 1 ? { status: 100, stderr: "E: Failed to fetch package.deb 404  Not Found\n" } : { status: 0 };
  });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0].args, ["download", "liba", "libb"]);
  assert.equal(result, path.join(dir, "retry"));
  for (const { cmd, args, opts } of calls.slice(1)) {
    assert.equal(cmd, "apt-get");
    assert.equal(opts.cwd, result);
    assert.equal(path.basename(opts.env.APT_CONFIG), "test-postgres-apt.conf");
    assert.ok(args.includes(`Dir::State::lists=${path.join(dir, "lists")}`));
    assert.ok(args.includes(`Dir::Cache=${path.join(dir, "cache")}`));
  }
  assert.equal(calls[1].args.at(-1), "update");
  assert.deepEqual(calls[2].args.slice(-3), calls[0].args);
});

test("a normal download or non-404 failure never refreshes the runner indexes", async () => {
  let calls = 0;
  const download = status => downloadPlaywrightPackages("unused", ["liba"], () => {
    calls++;
    return { status };
  });
  assert.equal(await download(0), "unused");
  await assert.rejects(download(100), /code 100/);
  assert.equal(calls, 2);
});

test("only a hosted WebKit job installs the pinned engine dependencies system-wide", () => {
  const engines = ["chromium", "webkit"];
  const hosted = { RUNNER_ENVIRONMENT: "github-hosted" };
  const calls = [];
  const record = (command, args) => calls.push([command, args]);
  assert.equal(installHostedWebKitDeps(engines, {}, record), false);
  assert.equal(installHostedWebKitDeps(engines, { RUNNER_ENVIRONMENT: "self-hosted" }, record), false);
  assert.equal(installHostedWebKitDeps(["chromium"], hosted, record), false);
  assert.equal(installHostedWebKitDeps(engines, hosted, record), true);
  assert.equal(calls.length, 1);
  const [[command, [cli, ...args]]] = calls;
  assert.equal(command, process.execPath);
  assert.ok(cli.endsWith(path.join("apps", "web", "node_modules", "@playwright", "test", "cli.js")));
  assert.deepEqual(args, ["install-deps", ...engines]);
});

test("a failed hosted WebKit installation stops setup before browser tests", () => {
  assert.throws(() => installHostedWebKitDeps(["webkit"], { RUNNER_ENVIRONMENT: "github-hosted" }, () => {
    throw new Error("dependency installation failed");
  }), /dependency installation failed/);
});
