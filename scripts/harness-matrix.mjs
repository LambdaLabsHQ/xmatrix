#!/usr/bin/env node
/**
 * Harness lifecycle test matrix orchestrator (`plan`, `run`, `summarize`).
 *
 * Drives the `#[ignore]` live integration test binary
 * `packages/cli-rs/crates/runtime/tests/harness_lifecycle_matrix.rs`
 * across isolated per-preset sandboxes and renders a unified Markdown + JSON
 * matrix across OSes and presets.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PRESETS_PATH = path.join(REPO_ROOT, "packages/protocol/src/agent-presets.json");

const CORE_PRESETS = [
  "codex",
  "claude",
  "opencode",
  "cursor",
  "antigravity",
  "grok",
  "gemini",
  "kimi",
];

const DEFAULT_ACTIONS = [
  "install",
  "check",
  "login_start",
  "auto_update",
  "update",
  "uninstall",
];

const STRIPPED_ENV_PREFIXES = [
  "XMATRIX_",
  "OPENAI_",
  "ANTHROPIC_",
  "CLAUDE_",
  "CODEX_",
  "GEMINI_",
  "GOOGLE_API_",
  "DEEPSEEK_",
  "XAI_",
  "GROK_",
  "CURSOR_",
  "KIMI_",
  "MOONSHOT_",
  "OPENCODE_",
  "COPILOT_",
  "GH_",
  "GITHUB_TOKEN",
  "AMP_",
  "AUTOHAND_",
  "AUGMENT_",
  "CLINE_",
  "CODEBUDDY_",
  "COMMAND_CODE_",
  "DASHSCOPE_",
  "DSH_",
  "FACTORY_",
  "GOOSE_",
  "JUNIE_",
  "MISTRAL_",
  "OMP_",
  "OPENCLAW_",
  "PI_CODING_AGENT_DIR",
  "PRIME_",
  "QWEN_",
  "QWENCLOUD_",
  "REASONIX_",
  "TRAECLI_",
  "VIBE_",
  "ACTIONS_RUNTIME_",
  "ACTIONS_ID_TOKEN_",
  "NVM_",
];

/** @testonly */
export function loadRealPresets(presetsPath = PRESETS_PATH) {
  const raw = JSON.parse(fs.readFileSync(presetsPath, "utf8"));
  return raw.filter((preset) => preset && typeof preset.id === "string" && preset.id !== "custom");
}

/** @testonly */
export function detectChangedPresetsFromJson(beforeJson, afterJson) {
  const beforeMap = new Map(
    (beforeJson || [])
      .filter((p) => p && typeof p.id === "string" && p.id !== "custom")
      .map((p) => [p.id, JSON.stringify(p)]),
  );
  const afterList = (afterJson || []).filter((p) => p && typeof p.id === "string" && p.id !== "custom");
  const changed = [];
  for (const preset of afterList) {
    if (beforeMap.get(preset.id) !== JSON.stringify(preset)) {
      changed.push(preset.id);
    }
  }
  return changed;
}

/** @testonly */
export function shardList(items, shardCount) {
  const count = Math.max(1, Math.min(shardCount, Math.max(1, items.length)));
  const shards = Array.from({ length: count }, () => []);
  for (let i = 0; i < items.length; i += 1) {
    shards[i % count].push(items[i]);
  }
  return shards.filter((shard) => shard.length > 0);
}

/** @testonly */
export function buildCleanSandboxEnv(sandboxDir, platform, baseEnv = process.env, cleanPath = true) {
  const env = {};
  for (const [key, value] of Object.entries(baseEnv)) {
    if (value === undefined) continue;
    const upper = key.toUpperCase();
    if (STRIPPED_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix))) continue;
    env[key] = value;
  }

  const isWin = platform === "win32";
  const home = path.join(sandboxDir, "home");
  const dirs = {
    home,
    xmatrixConfig: path.join(sandboxDir, "xmatrix-config"),
    xdgConfig: isWin ? path.join(home, "AppData", "Roaming") : path.join(home, ".config"),
    xdgData: isWin ? path.join(home, "AppData", "Local") : path.join(home, ".local", "share"),
    xdgCache: isWin ? path.join(home, "AppData", "Local", "Cache") : path.join(home, ".cache"),
    xdgState: path.join(home, ".local", "state"),
    npmPrefix: path.join(sandboxDir, "npm-global"),
    bunInstall: path.join(sandboxDir, "bun"),
    uvToolDir: path.join(sandboxDir, "uv-tools"),
    uvToolBinDir: path.join(home, ".local", "bin"),
    cargoHome: path.join(sandboxDir, "cargo"),
    tmpDir: path.join(sandboxDir, "tmp"),
  };

  const sep = isWin ? ";" : ":";
  const sandboxBins = isWin
    ? [
        dirs.npmPrefix,
        path.join(dirs.home, ".local", "bin"),
        path.join(dirs.bunInstall, "bin"),
        dirs.uvToolBinDir,
        path.join(dirs.cargoHome, "bin"),
      ]
    : [
        path.join(dirs.npmPrefix, "bin"),
        path.join(dirs.home, ".local", "bin"),
        path.join(dirs.bunInstall, "bin"),
        dirs.uvToolBinDir,
        path.join(dirs.cargoHome, "bin"),
      ];

  let systemPath;
  if (cleanPath) {
    if (isWin) {
      const sysRoot = baseEnv.SystemRoot || baseEnv.SYSTEMROOT || "C:\\Windows";
      systemPath = [
        path.join(sysRoot, "System32"),
        sysRoot,
        path.join(sysRoot, "System32", "Wbem"),
        path.join(sysRoot, "System32", "WindowsPowerShell", "v1.0"),
      ].join(sep);
    } else if (platform === "darwin") {
      systemPath = "/usr/bin:/bin:/usr/sbin:/sbin";
    } else {
      systemPath = "/usr/bin:/bin:/usr/sbin:/sbin";
    }
  } else {
    systemPath = baseEnv.PATH || baseEnv.Path || "";
  }

  env.HOME = dirs.home;
  env.XMATRIX_CONFIG_DIR = dirs.xmatrixConfig;
  if (!isWin) {
    env.XDG_CONFIG_HOME = dirs.xdgConfig;
    env.XDG_DATA_HOME = dirs.xdgData;
    env.XDG_CACHE_HOME = dirs.xdgCache;
    env.XDG_STATE_HOME = dirs.xdgState;
  }
  env.NPM_CONFIG_PREFIX = dirs.npmPrefix;
  env.NPM_CONFIG_CACHE = path.join(dirs.xdgCache, "npm");
  env.BUN_INSTALL = dirs.bunInstall;
  env.UV_TOOL_DIR = dirs.uvToolDir;
  env.UV_TOOL_BIN_DIR = dirs.uvToolBinDir;
  env.CARGO_HOME = dirs.cargoHome;
  env.TMPDIR = dirs.tmpDir;
  env.TEMP = dirs.tmpDir;
  env.TMP = dirs.tmpDir;
  env.CI = "1";
  env.NONINTERACTIVE = "1";
  env.NO_COLOR = "1";

  const combinedPath = [...sandboxBins, systemPath].filter(Boolean).join(sep);
  env.PATH = combinedPath;
  if (isWin) {
    env.Path = combinedPath;
    env.USERPROFILE = dirs.home;
    env.APPDATA = dirs.xdgConfig;
    env.LOCALAPPDATA = dirs.xdgData;
    const parsed = path.parse(dirs.home);
    if (parsed.root) {
      env.HOMEDRIVE = parsed.root.replace(/\\$/u, "");
      env.HOMEPATH = dirs.home.slice(env.HOMEDRIVE.length) || "\\";
    }
  }

  return { env, dirs };
}

function parseCliArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith("--")) continue;
    const eq = token.indexOf("=");
    if (eq !== -1) {
      flags[token.slice(2, eq)] = token.slice(eq + 1);
    } else {
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[token.slice(2)] = next;
        i += 1;
      } else {
        flags[token.slice(2)] = "true";
      }
    }
  }
  return { command, flags };
}

function gitChangedFiles(baseRef) {
  try {
    const output = execFileSync("git", ["diff", "--name-only", `${baseRef}...HEAD`], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    return output
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function gitJsonAtRef(ref, relPath) {
  try {
    const text = execFileSync("git", ["show", `${ref}:${relPath}`], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    return JSON.parse(text);
  } catch {
    return [];
  }
}

function planCommand(flags) {
  const allPresets = loadRealPresets().map((p) => p.id);
  const allSet = new Set(allPresets);
  const scope = flags.scope || "core";
  const osList = (flags.os && flags.os !== "all" ? flags.os.split(",") : ["linux", "macos", "windows"])
    .map((s) => s.trim())
    .filter(Boolean);
  const shardCount = Number.parseInt(flags.shards || "4", 10) || 4;

  let selected = [];
  if (flags.presets) {
    selected = flags.presets
      .split(",")
      .map((s) => s.trim())
      .filter((id) => allSet.has(id));
  } else if (scope === "all") {
    selected = allPresets;
  } else if (scope === "core") {
    selected = CORE_PRESETS.filter((id) => allSet.has(id));
  } else if (scope === "diff") {
    const baseRef = flags.base || "origin/HEAD";
    const changedFiles = gitChangedFiles(baseRef);
    const touchesDaemonHarness = changedFiles.some(
      (file) =>
        file.startsWith("packages/cli-rs/crates/runtime/src/runtime_daemon_harness_") ||
        file === "packages/cli-rs/crates/runtime/tests/harness_lifecycle_matrix.rs" ||
        file === "scripts/harness-matrix.mjs",
    );
    const presetChanges = changedFiles.includes("packages/protocol/src/agent-presets.json")
      ? detectChangedPresetsFromJson(
          gitJsonAtRef(baseRef, "packages/protocol/src/agent-presets.json"),
          JSON.parse(fs.readFileSync(PRESETS_PATH, "utf8")),
        )
      : [];
    const merged = new Set(presetChanges);
    if (touchesDaemonHarness) {
      for (const id of CORE_PRESETS) {
        if (allSet.has(id)) merged.add(id);
      }
    }
    selected = [...merged];
  } else {
    throw new Error(`Unknown scope: ${scope}`);
  }

  const runnerMap = {
    linux: "ubuntu-24.04",
    macos: "macos-26",
    windows: "windows-2022",
  };
  const matrix = [];
  for (const targetOs of osList) {
    const runner = runnerMap[targetOs];
    if (!runner) throw new Error(`Unsupported OS target: ${targetOs}`);
    const osShards = shardList(selected, targetOs === "macos" ? Math.min(shardCount, 2) : shardCount);
    for (let i = 0; i < osShards.length; i += 1) {
      matrix.push({
        os: targetOs,
        runner,
        shard: i + 1,
        shardCount: osShards.length,
        presets: osShards[i].join(","),
        scenarios: i === 0 ? "latest-registries,opencode-stale-db" : "",
      });
    }
  }

  const payload = {
    scope,
    presetCount: selected.length,
    presets: selected,
    os: osList,
    matrix,
  };
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function buildMatrixTestBinary() {
  const output = execFileSync(
    "cargo",
    [
      "test",
      "--manifest-path",
      path.join(REPO_ROOT, "packages/cli-rs/Cargo.toml"),
      "-p",
      "xmatrix-cli-runtime",
      "--test",
      "harness_lifecycle_matrix",
      "--no-run",
      "--message-format=json",
    ],
    { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  for (const line of output.split(/\r?\n/u)) {
    if (!line.trim().startsWith("{")) continue;
    const msg = JSON.parse(line);
    if (
      msg.reason === "compiler-artifact" &&
      msg.target?.name === "harness_lifecycle_matrix" &&
      typeof msg.executable === "string"
    ) {
      return msg.executable;
    }
  }
  throw new Error("Could not locate compiled harness_lifecycle_matrix test binary");
}

function runTestBinary(testBin, testName, env, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(testBin, [testName, "--exact", "--ignored", "--nocapture"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdout = [];
    const stderr = [];
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({
        code: -1,
        timedOut,
        durationMs: Date.now() - started,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: `${Buffer.concat(stderr).toString("utf8")}\n${error.message}`,
      });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        code: code ?? -1,
        timedOut,
        durationMs: Date.now() - started,
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
      });
    });
  });
}

function cleanupSandbox(sandbox) {
  try {
    fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
  } catch (error) {
    process.stderr.write(`[matrix] warning: could not remove sandbox ${sandbox}: ${error.message}\n`);
  }
}

function prepareSandbox(prefix, fileName, cleanPath, extraEnv) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const resultFile = path.join(sandbox, fileName);
  const { env, dirs } = buildCleanSandboxEnv(sandbox, process.platform, process.env, cleanPath);
  for (const dir of Object.values(dirs)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  Object.assign(env, extraEnv, { XMATRIX_HARNESS_MATRIX_RESULT_FILE: resultFile });
  return { sandbox, resultFile, env };
}

async function runCommand(flags) {
  const allPresets = loadRealPresets();
  const presetMap = new Map(allPresets.map((p) => [p.id, p]));
  const presetIds = flags.presets
    ? flags.presets.split(",").map((s) => s.trim()).filter(Boolean)
    : CORE_PRESETS;
  const actions = flags.actions || DEFAULT_ACTIONS.join(",");
  const scenarios = flags.scenarios
    ? flags.scenarios.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const cleanPath = flags["clean-path"] !== "false";
  const defaultTimeout = process.platform === "win32" ? 480 : 360;
  const timeoutSec = Number.parseInt(flags["timeout-sec"] || String(defaultTimeout), 10) || defaultTimeout;
  const outPath = flags.out ? path.resolve(flags.out) : null;
  const failOnError = flags["fail-on-error"] === "true";

  const testBin = flags["test-bin"] ? path.resolve(flags["test-bin"]) : buildMatrixTestBinary();
  process.stderr.write(`Using test binary: ${testBin}\n`);

  const presetReports = [];
  for (const presetId of presetIds) {
    if (!presetMap.has(presetId)) {
      process.stderr.write(`Skipping unknown preset: ${presetId}\n`);
      continue;
    }
    const { sandbox, resultFile, env } = prepareSandbox(
      `xmatrix-hm-${presetId}-`,
      "result.json",
      cleanPath,
      {
        XMATRIX_HARNESS_MATRIX_PRESET: presetId,
        XMATRIX_HARNESS_MATRIX_ACTIONS: actions,
      },
    );

    process.stderr.write(`[matrix] ${presetId} (${process.platform}/${process.arch})...\n`);
    const execRes = await runTestBinary(
      testBin,
      "harness_lifecycle_matrix_preset",
      env,
      timeoutSec * 1000,
    );

    let report;
    if (fs.existsSync(resultFile)) {
      report = JSON.parse(fs.readFileSync(resultFile, "utf8"));
    } else {
      const actionMap = {};
      for (const act of actions.split(",").map((s) => s.trim()).filter(Boolean)) {
        actionMap[act] = {
          status: "fail",
          durationMs: execRes.durationMs,
          reason: execRes.timedOut
            ? `preset timed out after ${timeoutSec}s`
            : `runner exited ${execRes.code} without report`,
          outputTail: (execRes.stderr || execRes.stdout).slice(-600),
        };
      }
      report = {
        presetId,
        displayName: presetMap.get(presetId)?.displayName || presetId,
        os: normalizeOs(process.platform),
        arch: process.arch,
        durationMs: execRes.durationMs,
        actions: actionMap,
      };
    }
    presetReports.push(report);
    const summaryLine = Object.entries(report.actions)
      .map(([k, v]) => `${k}:${v.status}`)
      .join(" ");
    process.stderr.write(`[matrix] ${presetId} done (${Math.round(report.durationMs / 1000)}s) -> ${summaryLine}\n`);
    cleanupSandbox(sandbox);
  }

  const scenarioReports = [];
  for (const scenario of scenarios) {
    const { sandbox, resultFile, env } = prepareSandbox(
      `xmatrix-hm-sc-${scenario}-`,
      "scenario.json",
      cleanPath,
      { XMATRIX_HARNESS_MATRIX_SCENARIO: scenario },
    );

    process.stderr.write(`[scenario] ${scenario}...\n`);
    const execRes = await runTestBinary(
      testBin,
      "harness_lifecycle_matrix_scenario",
      env,
      timeoutSec * 1000,
    );
    let report;
    if (fs.existsSync(resultFile)) {
      report = JSON.parse(fs.readFileSync(resultFile, "utf8"));
    } else {
      report = {
        scenario,
        os: normalizeOs(process.platform),
        arch: process.arch,
        status: "fail",
        durationMs: execRes.durationMs,
        summary: execRes.timedOut
          ? `scenario timed out after ${timeoutSec}s`
          : `runner exited ${execRes.code} without report`,
      };
    }
    scenarioReports.push(report);
    process.stderr.write(`[scenario] ${scenario} -> ${report.status} (${report.summary || ""})\n`);
    cleanupSandbox(sandbox);
  }

  const shardReport = {
    generatedAt: new Date().toISOString(),
    os: process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux",
    arch: process.arch,
    cleanPath,
    presets: presetReports,
    scenarios: scenarioReports,
  };

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(shardReport, null, 2)}\n`);
  }

  const md = renderMatrixMarkdown([shardReport]);
  process.stdout.write(`${md}\n`);

  const hasFailures =
    presetReports.some((p) => Object.values(p.actions).some((a) => a.status === "fail")) ||
    scenarioReports.some((s) => s.status === "fail");
  if (failOnError && hasFailures) {
    process.exitCode = 1;
  }
}

function statusCell(actionName, actionReport) {
  if (!actionReport) return "—";
  if (actionReport.status === "pass") {
    if ((actionName === "install" || actionName === "update") && actionReport.version) {
      return `✅ ${actionReport.version}`;
    }
    if (actionName === "login_start" && actionReport.verificationHost) {
      return `✅ ${actionReport.verificationHost}`;
    }
    if (actionName === "check") {
      return `✅ ${actionReport.login || "ok"}`;
    }
    if (actionName === "auto_update") return "✅ on/off";
    if (actionName === "uninstall") return "✅ removed";
    return "✅";
  }
  if (actionReport.status === "skip") return "⏭️";
  const tag = actionReport.exitCode !== undefined && actionReport.exitCode !== null
    ? ` (exit ${actionReport.exitCode})`
    : "";
  return `❌${tag}`;
}

function normalizeOs(osName) {
  if (osName === "darwin") return "macos";
  if (osName === "win32") return "windows";
  return osName || "unknown";
}

function collectJsonFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsonFiles(full));
    } else if (entry.name.endsWith(".json")) {
      results.push(full);
    }
  }
  return results;
}

/** @testonly */
export function renderMatrixMarkdown(shardReports) {
  const rows = [];
  const scenarios = [];
  for (const shard of shardReports) {
    for (const preset of shard.presets || []) {
      rows.push({ ...preset, os: normalizeOs(preset.os || shard.os) });
    }
    for (const sc of shard.scenarios || []) {
      scenarios.push({ ...sc, os: normalizeOs(sc.os || shard.os) });
    }
  }

  const osOrder = { linux: 0, macos: 1, windows: 2 };
  rows.sort((a, b) => a.presetId.localeCompare(b.presetId) || (osOrder[a.os] ?? 9) - (osOrder[b.os] ?? 9));

  const totals = { rows: rows.length, fullyPassed: 0, withFailures: 0, actionsPass: 0, actionsFail: 0, actionsSkip: 0 };
  const byOs = new Map();
  const failures = [];

  for (const row of rows) {
    const osStats = byOs.get(row.os) || { total: 0, pass: 0, fail: 0 };
    osStats.total += 1;
    let rowFailed = false;
    for (const [actionName, actionRep] of Object.entries(row.actions || {})) {
      if (actionRep.status === "pass") totals.actionsPass += 1;
      else if (actionRep.status === "skip") totals.actionsSkip += 1;
      else {
        totals.actionsFail += 1;
        rowFailed = true;
        failures.push({
          presetId: row.presetId,
          os: row.os,
          action: actionName,
          reason: actionRep.reason || "failed",
          exitCode: actionRep.exitCode,
          outputTail: actionRep.outputTail || "",
        });
      }
    }
    if (rowFailed) {
      totals.withFailures += 1;
      osStats.fail += 1;
    } else {
      totals.fullyPassed += 1;
      osStats.pass += 1;
    }
    byOs.set(row.os, osStats);
  }

  const lines = [];
  lines.push("# Harness Lifecycle Test Matrix Report");
  lines.push("");
  lines.push(
    `- **Preset × OS cells**: ${totals.rows} (${totals.fullyPassed} fully green, ${totals.withFailures} with failures)`,
  );
  lines.push(
    `- **Action checks**: ✅ ${totals.actionsPass} pass · ❌ ${totals.actionsFail} fail · ⏭️ ${totals.actionsSkip} skip`,
  );
  for (const [osName, stats] of [...byOs.entries()].sort((a, b) => (osOrder[a[0]] ?? 9) - (osOrder[b[0]] ?? 9))) {
    lines.push(`- **${osName}**: ${stats.pass}/${stats.total} presets fully green (${stats.fail} failing)`);
  }

  lines.push("");
  lines.push("## Matrix");
  lines.push("");
  lines.push("| Preset | OS | Install & Probe | Check | Login Start | AutoUpdate | Update | Uninstall | Time |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | ---: |");
  for (const row of rows) {
    const a = row.actions || {};
    const secs = `${Math.round((row.durationMs || 0) / 1000)}s`;
    lines.push(
      `| \`${row.presetId}\` | ${row.os} | ${statusCell("install", a.install)} | ${statusCell("check", a.check)} | ${statusCell("login_start", a.login_start)} | ${statusCell("auto_update", a.auto_update)} | ${statusCell("update", a.update)} | ${statusCell("uninstall", a.uninstall)} | ${secs} |`,
    );
  }

  if (scenarios.length > 0) {
    lines.push("");
    lines.push("## Specialty Scenarios");
    lines.push("");
    lines.push("| Scenario | OS | Status | Summary | Time |");
    lines.push("| --- | --- | --- | --- | ---: |");
    for (const sc of scenarios) {
      const icon = sc.status === "pass" ? "✅" : sc.status === "skip" ? "⏭️" : "❌";
      const summary = String(sc.summary || "").replace(/[\\|]/gu, "\\$&").replace(/\r?\n/gu, " ");
      lines.push(`| \`${sc.scenario}\` | ${sc.os} | ${icon} | ${summary} | ${Math.round((sc.durationMs || 0) / 1000)}s |`);
    }
  }

  if (failures.length > 0) {
    lines.push("");
    lines.push("## Failure Details");
    lines.push("");
    for (const f of failures) {
      const exitStr = f.exitCode !== undefined && f.exitCode !== null ? ` (exit ${f.exitCode})` : "";
      lines.push(`- **\`${f.presetId}\` (${f.os}) · \`${f.action}\`**${exitStr}: ${f.reason}`);
      if (f.outputTail) {
        const oneLine = f.outputTail.replace(/\s+/gu, " ").trim().slice(-240);
        lines.push(`  - tail: \`${oneLine.replace(/`/gu, "'")}\``);
      }
    }
  }

  return lines.join("\n");
}

function summarizeCommand(flags) {
  const inDir = path.resolve(flags.in || ".");
  const files = collectJsonFiles(inDir);
  const shardReports = files.map((file) => JSON.parse(fs.readFileSync(file, "utf8")));
  const md = renderMatrixMarkdown(shardReports);

  if (flags["markdown-out"]) {
    const mdOut = path.resolve(flags["markdown-out"]);
    fs.mkdirSync(path.dirname(mdOut), { recursive: true });
    fs.writeFileSync(mdOut, `${md}\n`);
  }
  if (flags["json-out"]) {
    const jsonOut = path.resolve(flags["json-out"]);
    fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
    fs.writeFileSync(jsonOut, `${JSON.stringify({ generatedAt: new Date().toISOString(), shards: shardReports }, null, 2)}\n`);
  }
  process.stdout.write(`${md}\n`);

  const failOnError = flags["fail-on-error"] === "true";
  const anyFailure = shardReports.some(
    (shard) =>
      (shard.presets || []).some((p) => Object.values(p.actions || {}).some((a) => a.status === "fail")) ||
      (shard.scenarios || []).some((s) => s.status === "fail"),
  );
  if (failOnError && anyFailure) {
    process.exitCode = 1;
  }
}

const CLI_DISPATCH = {
  plan: (flags) => planCommand(flags),
  run: (flags) => runCommand(flags),
  summarize: (flags) => summarizeCommand(flags),
};

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { command, flags } = parseCliArgs(process.argv.slice(2));
  const handler = CLI_DISPATCH[command];
  if (!handler) {
    process.stderr.write("Usage: node scripts/harness-matrix.mjs <plan|run|summarize> [options]\n");
    process.exitCode = 2;
  } else {
    await handler(flags);
  }
}
