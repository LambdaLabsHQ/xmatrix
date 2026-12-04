import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";

async function buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, outFile }) {
  const hubRequire = createRequire(path.join(hubDir, "package.json"));
  const esbuild = createRequire(hubRequire.resolve("tsx/package.json"))("esbuild");
  mkdirSync(path.dirname(outFile), { recursive: true });
  await esbuild.build({
    entryPoints: [entrypoint],
    outfile: outFile,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "node",
    target: "node22",
    external: ["cloudflare:*", "node:*"],
    loader: { ".md": "text" },
    alias: { "@xmatrix/decision-model": decisionModel },
    banner: {
      js: 'import { createRequire as __hubInProcCreateRequire } from "node:module"; const require = __hubInProcCreateRequire(import.meta.url);',
    },
  });
}

function runWranglerDryRun({ hubDir, configPath, outDir, entrypoint }) {
  return new Promise((resolve, reject) => {
    const wranglerCli = path.join(hubDir, "node_modules/wrangler/bin/wrangler.js");
    const child = spawn(
      process.execPath,
      [
        wranglerCli,
        "deploy",
        "--config",
        configPath,
        "--dry-run",
        "--outdir",
        outDir,
        entrypoint,
      ],
      { cwd: hubDir, env: process.env, stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    let stdout = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (status, signal) => {
      if (status === 0) resolve();
      else {
        reject(new Error(
          `Hub test worker prebundle failed (${status ?? signal}):\n${(stderr || stdout).slice(-1200)}`,
        ));
      }
    });
  });
}

function writePrebundledRuntimeConfig(baseConfigText, targetPath) {
  const prebundledConfig = baseConfigText
    .replace('main = "src/index-scoped-authority-test.ts"', 'main = "index-scoped-authority-test.js"')
    .replace('globs = ["**/prompts/*.md"]', 'globs = ["**/*.md"]');
  writeFileSync(targetPath, prebundledConfig, "utf8");
}

/**
 * Prebundle the default and PostgreSQL-aliased Hub test workers once per suite
 * invocation so `unstable_dev(..., { bundle: false })` skips repeated esbuild
 * compiles across all e2e test files.
 */
export async function prebundleHubTestWorkers({ hubDir }) {
  const startedAt = Date.now();
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-prebundle-"));
  const baseConfigPath = path.join(hubDir, "wrangler.test.toml");
  const baseConfigText = readFileSync(baseConfigPath, "utf8");
  const entrypoint = path.join(hubDir, "src/index-scoped-authority-test.ts");
  const decisionModel = path.join(hubDir, "test/fixtures/local-routing-decision.mjs");

  const defaultOutDir = path.join(rootDir, "default");
  const pgOutDir = path.join(rootDir, "pg");
  const inprocEntry = path.join(rootDir, "inproc", "index-scoped-authority-test.mjs");
  const pgBuildConfigPath = path.join(rootDir, "wrangler.pg-build.toml");
  writeFileSync(
    pgBuildConfigPath,
    `${baseConfigText.replace('main = "src/index-scoped-authority-test.ts"', `main = ${JSON.stringify(entrypoint)}`)}\n[alias]\n`
      + `"@xmatrix/decision-model" = ${JSON.stringify(decisionModel)}\n`,
    "utf8",
  );

  try {
    await Promise.all([
      runWranglerDryRun({ hubDir, configPath: baseConfigPath, outDir: defaultOutDir, entrypoint }),
      runWranglerDryRun({ hubDir, configPath: pgBuildConfigPath, outDir: pgOutDir, entrypoint }),
      buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, outFile: inprocEntry }),
    ]);

    const defaultConfig = path.join(defaultOutDir, "wrangler.prebundle.toml");
    const pgConfig = path.join(pgOutDir, "wrangler.prebundle.toml");
    writePrebundledRuntimeConfig(baseConfigText, defaultConfig);
    writePrebundledRuntimeConfig(baseConfigText, pgConfig);

    const defaultEntry = path.join(defaultOutDir, "index-scoped-authority-test.js");
    const pgEntry = path.join(pgOutDir, "index-scoped-authority-test.js");
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`[hub-tests] prebundled default + pg + inproc test workers in ${seconds}s`);

    return {
      env: {
        XMATRIX_HUB_PREBUNDLED_DEFAULT_ENTRY: defaultEntry,
        XMATRIX_HUB_PREBUNDLED_DEFAULT_CONFIG: defaultConfig,
        XMATRIX_HUB_PREBUNDLED_PG_ENTRY: pgEntry,
        XMATRIX_HUB_PREBUNDLED_PG_CONFIG: pgConfig,
        XMATRIX_HUB_PREBUNDLED_INPROC_ENTRY: inprocEntry,
      },
      cleanup() {
        rmSync(rootDir, { recursive: true, force: true });
      },
    };
  } catch (error) {
    rmSync(rootDir, { recursive: true, force: true });
    throw error;
  }
}
