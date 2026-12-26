import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { readProtocolExportEntries } from "./platform-preload-hooks.mjs";

function protocolSourceAliases(packagesDir) {
  const aliases = {};
  for (const { specifier, relTs } of readProtocolExportEntries(packagesDir)) {
    const sourcePath = path.join(packagesDir, "protocol", "src", relTs);
    if (existsSync(sourcePath)) {
      aliases[specifier] = sourcePath;
    }
  }
  return aliases;
}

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

async function pretranspileDirectory(esbuild, { srcRoot, outDir, withSourceMap }) {
  const entryPoints = collectTypeScriptSources(srcRoot);
  if (entryPoints.length === 0) return "";
  mkdirSync(outDir, { recursive: true });
  await esbuild.build({
    entryPoints,
    outdir: outDir,
    outbase: srcRoot,
    bundle: false,
    format: "esm",
    platform: "node",
    target: "node22",
    sourcemap: withSourceMap ? "inline" : false,
  });
  return outDir;
}

async function pretranspileHubSources({
  hubDir,
  outDir,
  includeHubSrc = true,
  includeBillingOfficialSrc = true,
  includeCoreMbtAndBilling = false,
  coreMbtDistDir = "",
  billingDistDir = "",
}) {
  const packagesDir = path.resolve(hubDir, "..");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "package.json"), '{"type":"module"}\n', "utf8");
  const withSourceMap = Boolean(process.env.NODE_V8_COVERAGE);
  const esbuild = loadHubEsbuild(hubDir);
  const coreMbtBillingPromise = includeCoreMbtAndBilling
    ? Promise.all([
        pretranspileDirectory(esbuild, {
          srcRoot: path.join(packagesDir, "core-mbt", "src"),
          outDir: coreMbtDistDir || path.join(packagesDir, "core-mbt", "dist"),
          withSourceMap,
        }),
        pretranspileDirectory(esbuild, {
          srcRoot: path.join(packagesDir, "billing", "src"),
          outDir: billingDistDir || path.join(packagesDir, "billing", "dist"),
          withSourceMap,
        }),
      ]).then(() => true)
    : Promise.resolve(false);
  const [hubSrc, dbSrc, protocolSrc, billingOfficialSrc] = await Promise.all([
    includeHubSrc
      ? pretranspileDirectory(esbuild, {
          srcRoot: path.join(hubDir, "src"),
          outDir: path.join(outDir, "hub"),
          withSourceMap,
        })
      : Promise.resolve(""),
    pretranspileDirectory(esbuild, {
      srcRoot: path.join(packagesDir, "db", "src"),
      outDir: path.join(outDir, "db"),
      withSourceMap,
    }),
    pretranspileDirectory(esbuild, {
      srcRoot: path.join(packagesDir, "protocol", "src"),
      outDir: path.join(outDir, "protocol"),
      withSourceMap,
    }),
    includeBillingOfficialSrc
      ? pretranspileDirectory(esbuild, {
          srcRoot: path.join(packagesDir, "billing-official", "src"),
          outDir: path.join(outDir, "billing-official"),
          withSourceMap,
        })
      : Promise.resolve(""),
    coreMbtBillingPromise,
  ]);
  return { hubSrc, dbSrc, protocolSrc, billingOfficialSrc, coreMbtBillingReady: coreMbtBillingPromise };
}

async function buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, protocolAliases, outFile }) {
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
    alias: { "@xmatrix/decision-model": decisionModel, ...protocolAliases },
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
        "--upload-source-maps=false",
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

async function buildWorkerdBundle({ hubDir, rootDir, protocolAliases, entrypoint, decisionModel }) {
  const pgOutDir = path.join(rootDir, "pg");
  const baseConfigPath = path.join(hubDir, "wrangler.test.toml");
  const baseConfigText = readFileSync(baseConfigPath, "utf8");
  const pgBuildConfigPath = path.join(rootDir, "wrangler.pg-build.toml");
  const wranglerAliasLines = Object.entries({
    "@xmatrix/decision-model": decisionModel,
    ...protocolAliases,
  })
    .map(([key, value]) => `${JSON.stringify(key)} = ${JSON.stringify(value)}`)
    .join("\n");
  writeFileSync(
    pgBuildConfigPath,
    `${baseConfigText.replace('main = "src/index-scoped-authority-test.ts"', `main = ${JSON.stringify(entrypoint)}`)}\n[alias]\n${wranglerAliasLines}\n`,
    "utf8",
  );
  const pgConfig = path.join(pgOutDir, "wrangler.prebundle.toml");
  const pgEntry = path.join(pgOutDir, "index-scoped-authority-test.js");
  await runWranglerDryRun({ hubDir, configPath: pgBuildConfigPath, outDir: pgOutDir, entrypoint });
  writePrebundledRuntimeConfig(baseConfigText, pgConfig);
  return { pgConfig, pgEntry };
}

function workerdPrebundleEnv({ pgEntry, pgConfig }) {
  return {
    XMATRIX_HUB_PREBUNDLED_DEFAULT_ENTRY: pgEntry,
    XMATRIX_HUB_PREBUNDLED_DEFAULT_CONFIG: pgConfig,
    XMATRIX_HUB_PREBUNDLED_PG_ENTRY: pgEntry,
    XMATRIX_HUB_PREBUNDLED_PG_CONFIG: pgConfig,
  };
}

async function withTempPrebundleDir(prefix, build) {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), prefix));
  const removeRoot = () => rmSync(rootDir, { recursive: true, force: true });
  try {
    return await build(rootDir, removeRoot);
  } catch (error) {
    removeRoot();
    throw error;
  }
}

/**
 * Prebundle only the PostgreSQL-aliased Workerd test worker via Wrangler so
 * `packages/hub/test/run-suite.mjs` can overlap Wrangler bundling (~4-5s) with
 * Wave 1 of non-Workerd Hub suites instead of blocking the entire suite.
 */
export async function prebundleWorkerdTestWorker({
  hubDir,
  logScope = "hub-tests",
}) {
  const startedAt = Date.now();
  return withTempPrebundleDir("xmatrix-hub-workerd-prebundle-", async (rootDir, removeRoot) => {
    const packagesDir = path.resolve(hubDir, "..");
    const { pgConfig, pgEntry } = await buildWorkerdBundle({
      hubDir,
      rootDir,
      protocolAliases: protocolSourceAliases(packagesDir),
      entrypoint: path.join(hubDir, "src/index-scoped-authority-test.ts"),
      decisionModel: path.join(hubDir, "test/fixtures/local-routing-decision.mjs"),
    });
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`[${logScope}] prebundled pg worker in ${seconds}s`);
    return {
      env: workerdPrebundleEnv({ pgEntry, pgConfig }),
      async cleanup() {
        removeRoot();
      },
    };
  });
}

/**
 * Prebundle the PostgreSQL-aliased Workerd and in-process Hub test workers and
 * pre-transpile `packages/hub/src/**\/*.ts` once per suite invocation so child
 * lanes load ESM directly without running `tsx` in every worker process.
 *
 * When `prepareWorkers` is provided (e.g. Turbo building `@xmatrix/core-mbt`
 * and `@xmatrix/billing`), source pre-transpiling starts immediately in
 * parallel while worker bundling waits only for `prepareWorkers()`.
 */
export async function prebundleHubTestWorkers({
  hubDir,
  includeWorkers = true,
  includeWorkerd = includeWorkers,
  includeInproc = includeWorkers,
  includeHubSrc = true,
  includeBillingOfficialSrc = true,
  includeCoreMbtAndBilling = false,
  coreMbtDistDir = "",
  billingDistDir = "",
  prepareWorkers = null,
  logScope = "hub-tests",
}) {
  const startedAt = Date.now();
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "xmatrix-hub-prebundle-"));
  const transpiledOutDir = path.join(rootDir, "transpiled");

  try {
    const transpilePromise = pretranspileHubSources({
      hubDir,
      outDir: transpiledOutDir,
      includeHubSrc,
      includeBillingOfficialSrc,
      includeCoreMbtAndBilling,
      coreMbtDistDir,
      billingDistDir,
    });

    if (!includeWorkerd && !includeInproc) {
      const [transpiled] = await Promise.all([
        transpilePromise,
        prepareWorkers ? prepareWorkers() : Promise.resolve(),
      ]);
      const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
      const targets = [
        ...(transpiled.hubSrc ? ["hub"] : []),
        ...(transpiled.dbSrc ? ["db"] : []),
        ...(transpiled.protocolSrc ? ["protocol"] : []),
        ...(transpiled.billingOfficialSrc ? ["billing-official"] : []),
        ...(includeCoreMbtAndBilling ? ["core-mbt", "billing"] : []),
      ].join(" + ");
      console.log(`[${logScope}] pretranspiled ${targets} sources in ${seconds}s`);
      return {
        env: {
          ...(transpiled.hubSrc ? { XMATRIX_HUB_PRETRANSPILED_SRC: transpiled.hubSrc } : {}),
          ...(transpiled.dbSrc ? { XMATRIX_HUB_PRETRANSPILED_DB_SRC: transpiled.dbSrc } : {}),
          ...(transpiled.protocolSrc ? { XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC: transpiled.protocolSrc } : {}),
          ...(transpiled.billingOfficialSrc
            ? { XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC: transpiled.billingOfficialSrc }
            : {}),
        },
        async cleanup() {
          await loadHubEsbuild(hubDir).stop?.();
          rmSync(rootDir, { recursive: true, force: true });
        },
      };
    }

    const packagesDir = path.resolve(hubDir, "..");
    const protocolAliases = protocolSourceAliases(packagesDir);
    const entrypoint = path.join(hubDir, "src/index-scoped-authority-test.ts");
    const decisionModel = path.join(hubDir, "test/fixtures/local-routing-decision.mjs");

    const inprocEntry = path.join(rootDir, "inproc", "index-scoped-authority-test.mjs");

    const buildWorkersPromise = (async () => {
      if (includeCoreMbtAndBilling) await transpilePromise;
      if (prepareWorkers) await prepareWorkers();
      let pgConfig = "";
      let pgEntry = "";
      const tasks = [];
      if (includeWorkerd) {
        tasks.push(
          buildWorkerdBundle({ hubDir, rootDir, protocolAliases, entrypoint, decisionModel })
            .then((built) => {
              pgConfig = built.pgConfig;
              pgEntry = built.pgEntry;
            }),
        );
      }
      if (includeInproc) {
        tasks.push(
          buildInProcessNodeBundle({ hubDir, entrypoint, decisionModel, protocolAliases, outFile: inprocEntry }),
        );
      }
      await Promise.all(tasks);
      return { pgConfig, pgEntry };
    })();

    const [workerBundles, transpiled] = await Promise.all([buildWorkersPromise, transpilePromise]);

    const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
    const workerSummary = [
      ...(includeWorkerd ? ["pg"] : []),
      ...(includeInproc ? ["inproc"] : []),
    ].join(" + ");
    console.log(`[${logScope}] prebundled ${workerSummary} worker(s) + hub/db/protocol sources in ${seconds}s`);

    return {
      env: {
        // Every remaining Workerd E2E either tests PostgreSQL/Norn routing or
        // the Cloudflare DO RPC boundary (which does not use @xmatrix/decision-model),
        // so both default and PG lanes reuse the single minified PG worker bundle.
        ...(includeWorkerd ? workerdPrebundleEnv(workerBundles) : {}),
        ...(includeInproc ? { XMATRIX_HUB_PREBUNDLED_INPROC_ENTRY: inprocEntry } : {}),
        ...(transpiled.hubSrc ? { XMATRIX_HUB_PRETRANSPILED_SRC: transpiled.hubSrc } : {}),
        ...(transpiled.dbSrc ? { XMATRIX_HUB_PRETRANSPILED_DB_SRC: transpiled.dbSrc } : {}),
        ...(transpiled.protocolSrc ? { XMATRIX_HUB_PRETRANSPILED_PROTOCOL_SRC: transpiled.protocolSrc } : {}),
        ...(transpiled.billingOfficialSrc
          ? { XMATRIX_HUB_PRETRANSPILED_BILLING_OFFICIAL_SRC: transpiled.billingOfficialSrc }
          : {}),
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
