import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";

function loadHubEsbuild(hubDir) {
  const hubRequire = createRequire(path.join(hubDir, "package.json"));
  return createRequire(hubRequire.resolve("tsx/package.json"))("esbuild");
}

function collectTypeScriptSources(directory, collected = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) collectTypeScriptSources(fullPath, collected);
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) collected.push(fullPath);
  }
  return collected;
}

async function pretranspileHubSources({ hubDir, outDir }) {
  const srcRoot = path.join(hubDir, "src");
  const entryPoints = collectTypeScriptSources(srcRoot);
  const transpiledSrcDir = path.join(outDir, "src");
  mkdirSync(transpiledSrcDir, { recursive: true });
  writeFileSync(path.join(outDir, "package.json"), '{"type":"module"}\n', "utf8");
  const withSourceMap = Boolean(process.env.NODE_V8_COVERAGE);
  await loadHubEsbuild(hubDir).build({
    entryPoints,
    outdir: transpiledSrcDir,
    outbase: srcRoot,
    bundle: false,
    format: "esm",
    platform: "node",
    target: "node22",
    sourcemap: withSourceMap ? "inline" : false,
  });
  return transpiledSrcDir;
}

async function buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, outFile }) {
  mkdirSync(path.dirname(outFile), { recursive: true });
  const withSourceMap = Boolean(process.env.NODE_V8_COVERAGE);
  await loadHubEsbuild(hubDir).build({
    entryPoints: [entrypoint],
    outfile: outFile,
    bundle: true,
    minify: !withSourceMap,
    sourcemap: withSourceMap ? "inline" : false,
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
        "--minify",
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
 * Prebundle the PostgreSQL-aliased Workerd and in-process Hub test workers and
 * pre-transpile `packages/hub/src/**\/*.ts` once per suite invocation so child
 * lanes load ESM directly without running `tsx` in every worker process.
 */
export async function prebundleHubTestWorkers({ hubDir, includeWorkers = true }) {
  const startedAt = Date.now();
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-prebundle-"));
  const transpiledOutDir = path.join(rootDir, "transpiled");

  try {
    if (!includeWorkers) {
      const transpiledSrc = await pretranspileHubSources({ hubDir, outDir: transpiledOutDir });
      const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
      console.log(`[hub-tests] pretranspiled hub sources in ${seconds}s`);
      return {
        env: { XMATRIX_HUB_PRETRANSPILED_SRC: transpiledSrc },
        async cleanup() {
          await loadHubEsbuild(hubDir).stop?.();
          rmSync(rootDir, { recursive: true, force: true });
        },
      };
    }

    const baseConfigPath = path.join(hubDir, "wrangler.test.toml");
    const baseConfigText = readFileSync(baseConfigPath, "utf8");
    const entrypoint = path.join(hubDir, "src/index-scoped-authority-test.ts");
    const decisionModel = path.join(hubDir, "test/fixtures/local-routing-decision.mjs");

    const pgOutDir = path.join(rootDir, "pg");
    const inprocEntry = path.join(rootDir, "inproc", "index-scoped-authority-test.mjs");
    const pgBuildConfigPath = path.join(rootDir, "wrangler.pg-build.toml");
    writeFileSync(
      pgBuildConfigPath,
      `${baseConfigText.replace('main = "src/index-scoped-authority-test.ts"', `main = ${JSON.stringify(entrypoint)}`)}\n[alias]\n`
        + `"@xmatrix/decision-model" = ${JSON.stringify(decisionModel)}\n`,
      "utf8",
    );

    const [, , transpiledSrc] = await Promise.all([
      runWranglerDryRun({ hubDir, configPath: pgBuildConfigPath, outDir: pgOutDir, entrypoint }),
      buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, outFile: inprocEntry }),
      pretranspileHubSources({ hubDir, outDir: transpiledOutDir }),
    ]);

    const pgConfig = path.join(pgOutDir, "wrangler.prebundle.toml");
    writePrebundledRuntimeConfig(baseConfigText, pgConfig);

    const pgEntry = path.join(pgOutDir, "index-scoped-authority-test.js");
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`[hub-tests] prebundled pg + inproc workers + hub sources in ${seconds}s`);

    return {
      env: {
        // Every remaining Workerd E2E either tests PostgreSQL/Norn routing or
        // the Cloudflare DO RPC boundary (which does not use @xmatrix/decision-model),
        // so both default and PG lanes reuse the single minified PG worker bundle.
        XMATRIX_HUB_PREBUNDLED_DEFAULT_ENTRY: pgEntry,
        XMATRIX_HUB_PREBUNDLED_DEFAULT_CONFIG: pgConfig,
        XMATRIX_HUB_PREBUNDLED_PG_ENTRY: pgEntry,
        XMATRIX_HUB_PREBUNDLED_PG_CONFIG: pgConfig,
        XMATRIX_HUB_PREBUNDLED_INPROC_ENTRY: inprocEntry,
        XMATRIX_HUB_PRETRANSPILED_SRC: transpiledSrc,
      },
      async cleanup() {
        await loadHubEsbuild(hubDir).stop?.();
        rmSync(rootDir, { recursive: true, force: true });
      },
    };
  } catch (error) {
    rmSync(rootDir, { recursive: true, force: true });
    throw error;
  }
}
