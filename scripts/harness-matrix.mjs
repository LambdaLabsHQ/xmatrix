#!/usr/bin/env node
/**
 * Harness lifecycle test matrix orchestrator (`plan`, `run`, `summarize`).
 *
 * Thin git/cargo/sandbox runner shell delegating preset diffing, sharding,
 * clean sandbox env construction, matrix planning, CLI parsing, and Markdown
 * table rendering to `scripts/mbt/ci_and_gates_core`.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  hmBuildCleanSandboxEnvJson,
  hmBuildPlanJson,
  hmDetectChangedPresetsJson,
  hmParseCliArgsJson,
  hmRenderMatrixMarkdown,
  hmShardListJson,
} from "./generated/scripts_bundle.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PRESETS_PATH = path.join(REPO_ROOT, "packages/protocol/src/agent-presets.json");
const CORE_PRESETS = ["codex", "claude", "opencode", "cursor", "antigravity", "grok", "gemini", "kimi"];
const DEFAULT_ACTIONS = ["install", "check", "login_start", "auto_update", "update", "uninstall"];

/** @testonly */
export function loadRealPresets(presetsPath = PRESETS_PATH) {
  const raw = JSON.parse(readFileSync(presetsPath, "utf8"));
  return raw.filter((preset) => preset && typeof preset.id === "string" && preset.id !== "custom");
}

/** @testonly */
export function detectChangedPresetsFromJson(beforeJson, afterJson) {
  return JSON.parse(hmDetectChangedPresetsJson(JSON.stringify(beforeJson || []), JSON.stringify(afterJson || [])));
}

/** @testonly */
export function shardList(items, shardCount) {
  return JSON.parse(hmShardListJson(items, shardCount));
}

/** @testonly */
export function buildCleanSandboxEnv(sandboxDir, platform, baseEnv = process.env, cleanPath = true) {
  const filtered = {};
  for (const [k, v] of Object.entries(baseEnv || {})) {
    if (v !== undefined) filtered[k] = String(v);
  }
  return JSON.parse(hmBuildCleanSandboxEnvJson(sandboxDir, platform, JSON.stringify(filtered), cleanPath));
}

/** @testonly */
export function renderMatrixMarkdown(shardReports) {
  return hmRenderMatrixMarkdown(JSON.stringify(shardReports || []));
}

function gitChangedFiles(baseRef) {
  try {
    return execFileSync("git", ["diff", "--name-only", `${baseRef}...HEAD`], { cwd: REPO_ROOT, encoding: "utf8" })
      .split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function gitJsonAtRef(ref, relPath) {
  try {
    return JSON.parse(execFileSync("git", ["show", `${ref}:${relPath}`], { cwd: REPO_ROOT, encoding: "utf8" }));
  } catch {
    return [];
  }
}

function planCommand(flags) {
  const allPresets = loadRealPresets().map((p) => p.id);
  const scope = flags.scope || "core";
  const baseRef = flags.base || "origin/HEAD";
  const changedFiles = scope === "diff" ? gitChangedFiles(baseRef) : [];
  const presetChanges = scope === "diff" && changedFiles.includes("packages/protocol/src/agent-presets.json")
    ? detectChangedPresetsFromJson(gitJsonAtRef(baseRef, "packages/protocol/src/agent-presets.json"), JSON.parse(readFileSync(PRESETS_PATH, "utf8")))
    : [];
  const res = JSON.parse(hmBuildPlanJson(JSON.stringify({
    allPresets,
    scope,
    presetsFlag: flags.presets || "",
    osFlag: flags.os || "",
    shardCount: Number.parseInt(flags.shards || "4", 10) || 4,
    changedFiles,
    presetChanges,
  })));
  if (!res.ok) throw new Error(res.error);
  process.stdout.write(`${JSON.stringify(res.value, null, 2)}\n`);
}

function buildMatrixTestBinary() {
  const output = execFileSync(
    "cargo",
    ["test", "--manifest-path", path.join(REPO_ROOT, "packages/cli-rs/Cargo.toml"), "-p", "xmatrix-cli-runtime", "--test", "harness_lifecycle_matrix", "--no-run", "--message-format=json"],
    { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  for (const line of output.split(/\r?\n/u)) {
    if (!line.trim().startsWith("{")) continue;
    const msg = JSON.parse(line);
    if (msg.reason === "compiler-artifact" && msg.target?.name === "harness_lifecycle_matrix" && typeof msg.executable === "string") {
      return msg.executable;
    }
  }
  throw new Error("Could not locate compiled harness_lifecycle_matrix test binary");
}

function runTestBinary(testBin, testName, env, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(testBin, [testName, "--exact", "--ignored", "--nocapture"], { env, stdio: ["ignore", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
    }, timeoutMs);
    child.stdout.on("data", (c) => stdout.push(c));
    child.stderr.on("data", (c) => stderr.push(c));
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: -1, timedOut, durationMs: Date.now() - started, stdout: Buffer.concat(stdout).toString("utf8"), stderr: `${Buffer.concat(stderr).toString("utf8")}\n${err.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, timedOut, durationMs: Date.now() - started, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") });
    });
  });
}

function cleanupSandbox(sandbox) {
  try {
    rmSync(sandbox, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
  } catch (error) {
    process.stderr.write(`[matrix] warning: could not remove sandbox ${sandbox}: ${error.message}\n`);
  }
}

function prepareSandbox(prefix, fileName, cleanPath, extraEnv) {
  const sandbox = mkdtempSync(path.join(tmpdir(), prefix));
  const resultFile = path.join(sandbox, fileName);
  const { env, dirs } = buildCleanSandboxEnv(sandbox, process.platform, process.env, cleanPath);
  for (const dir of Object.values(dirs)) mkdirSync(dir, { recursive: true });
  Object.assign(env, extraEnv, { XMATRIX_HARNESS_MATRIX_RESULT_FILE: resultFile });
  return { sandbox, resultFile, env };
}

function hostOs() {
  return process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";
}

async function runCommand(flags) {
  const presetMap = new Map(loadRealPresets().map((p) => [p.id, p]));
  const presetIds = flags.presets ? flags.presets.split(",").map((s) => s.trim()).filter(Boolean) : CORE_PRESETS;
  const actions = flags.actions || DEFAULT_ACTIONS.join(",");
  const scenarios = flags.scenarios ? flags.scenarios.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const cleanPath = flags["clean-path"] !== "false";
  const defaultTimeout = process.platform === "win32" ? 480 : 360;
  const timeoutSec = Number.parseInt(flags["timeout-sec"] || String(defaultTimeout), 10) || defaultTimeout;
  const testBin = flags["test-bin"] ? path.resolve(flags["test-bin"]) : buildMatrixTestBinary();
  process.stderr.write(`Using test binary: ${testBin}\n`);

  const presetReports = [];
  for (const presetId of presetIds) {
    if (!presetMap.has(presetId)) {
      process.stderr.write(`Skipping unknown preset: ${presetId}\n`);
      continue;
    }
    const { sandbox, resultFile, env } = prepareSandbox(`xmatrix-hm-${presetId}-`, "result.json", cleanPath, {
      XMATRIX_HARNESS_MATRIX_PRESET: presetId, XMATRIX_HARNESS_MATRIX_ACTIONS: actions,
    });
    process.stderr.write(`[matrix] ${presetId} (${process.platform}/${process.arch})...\n`);
    const execRes = await runTestBinary(testBin, "harness_lifecycle_matrix_preset", env, timeoutSec * 1000);
    let report;
    if (existsSync(resultFile)) {
      report = JSON.parse(readFileSync(resultFile, "utf8"));
    } else {
      const actionMap = Object.fromEntries(actions.split(",").map((s) => s.trim()).filter(Boolean).map((act) => [act, {
        status: "fail", durationMs: execRes.durationMs,
        reason: execRes.timedOut ? `preset timed out after ${timeoutSec}s` : `runner exited ${execRes.code} without report`,
        outputTail: (execRes.stderr || execRes.stdout).slice(-600),
      }]));
      report = { presetId, displayName: presetMap.get(presetId)?.displayName || presetId, os: hostOs(), arch: process.arch, durationMs: execRes.durationMs, actions: actionMap };
    }
    presetReports.push(report);
    process.stderr.write(`[matrix] ${presetId} done (${Math.round(report.durationMs / 1000)}s) -> ${Object.entries(report.actions).map(([k, v]) => `${k}:${v.status}`).join(" ")}\n`);
    cleanupSandbox(sandbox);
  }

  const scenarioReports = [];
  for (const scenario of scenarios) {
    const { sandbox, resultFile, env } = prepareSandbox(`xmatrix-hm-sc-${scenario}-`, "scenario.json", cleanPath, { XMATRIX_HARNESS_MATRIX_SCENARIO: scenario });
    process.stderr.write(`[scenario] ${scenario}...\n`);
    const execRes = await runTestBinary(testBin, "harness_lifecycle_matrix_scenario", env, timeoutSec * 1000);
    const report = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, "utf8")) : {
      scenario, os: hostOs(), arch: process.arch, status: "fail", durationMs: execRes.durationMs,
      summary: execRes.timedOut ? `scenario timed out after ${timeoutSec}s` : `runner exited ${execRes.code} without report`,
    };
    scenarioReports.push(report);
    process.stderr.write(`[scenario] ${scenario} -> ${report.status} (${report.summary || ""})\n`);
    cleanupSandbox(sandbox);
  }

  const shardReport = { generatedAt: new Date().toISOString(), os: hostOs(), arch: process.arch, cleanPath, presets: presetReports, scenarios: scenarioReports };
  if (flags.out) {
    const outPath = path.resolve(flags.out);
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify(shardReport, null, 2)}\n`);
  }
  process.stdout.write(`${renderMatrixMarkdown([shardReport])}\n`);
  const hasFailures = presetReports.some((p) => Object.values(p.actions).some((a) => a.status === "fail")) || scenarioReports.some((s) => s.status === "fail");
  if (flags["fail-on-error"] === "true" && hasFailures) process.exitCode = 1;
}

function collectJsonFiles(dir) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectJsonFiles(full));
    else if (entry.name.endsWith(".json")) results.push(full);
  }
  return results;
}

function summarizeCommand(flags) {
  const shardReports = collectJsonFiles(path.resolve(flags.in || ".")).map((file) => JSON.parse(readFileSync(file, "utf8")));
  const md = renderMatrixMarkdown(shardReports);
  if (flags["markdown-out"]) {
    const mdOut = path.resolve(flags["markdown-out"]);
    mkdirSync(path.dirname(mdOut), { recursive: true });
    writeFileSync(mdOut, `${md}\n`);
  }
  if (flags["json-out"]) {
    const jsonOut = path.resolve(flags["json-out"]);
    mkdirSync(path.dirname(jsonOut), { recursive: true });
    writeFileSync(jsonOut, `${JSON.stringify({ generatedAt: new Date().toISOString(), shards: shardReports }, null, 2)}\n`);
  }
  process.stdout.write(`${md}\n`);
  const anyFailure = shardReports.some((s) => (s.presets || []).some((p) => Object.values(p.actions || {}).some((a) => a.status === "fail")) || (s.scenarios || []).some((sc) => sc.status === "fail"));
  if (flags["fail-on-error"] === "true" && anyFailure) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { command, flags } = JSON.parse(hmParseCliArgsJson(process.argv.slice(2)));
  const handler = { plan: planCommand, run: runCommand, summarize: summarizeCommand }[command];
  if (!handler) {
    process.stderr.write("Usage: node scripts/harness-matrix.mjs <plan|run|summarize> [options]\n");
    process.exitCode = 2;
  } else {
    await handler(flags);
  }
}
