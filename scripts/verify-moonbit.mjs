#!/usr/bin/env node
/**
 * Builds, tests, and formally verifies `packages/core-mbt` via MoonBit (`moon prove` + Z3),
 * and synchronizes or drift-checks the deterministic ESM output under `packages/core-mbt/generated/`.
 *
 * Modes:
 *   --write : compile, prove, test, and write `packages/core-mbt/generated/core.mjs` + `.d.ts`
 *   --check : compile, prove, test, and fail if `packages/core-mbt/generated/` drifts from `.mbt` source
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
  analyzeContractCompleteness,
  buildProverEnv,
  checkPreconditionVacuity,
  parseMoonBitPackage,
  parseMoonCoverageSummary,
} from "./formal-coverage.mjs";
import {
  checkMoonBitOutput,
  countMoonBitSourceFiles,
  discoverCoLocatedMoonBitPackages,
  hashMoonBitRootInputs,
  loadMoonBitPassCache,
  readOptionalUtf8,
  resolveMoonBitCacheConfig,
  runMoonCommand,
  runWithConcurrency,
  saveMoonBitPassCache,
  verifyOrBuildCoLocatedMoonBitPackage,
  writeFileAtomically,
} from "./moonbit-build-lib.mjs";

const execFileAsync = promisify(execFile);

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mbtDir = path.join(rootDir, "packages/core-mbt/mbt");
const generatedDir = path.join(rootDir, "packages/core-mbt/generated");
const buildOutDir = path.join(mbtDir, "_build/js/release/build");

const ARTIFACTS = [
  ["core.js", "core.js"],
  ["core.d.ts", "core.d.ts"],
  ["moonbit.d.ts", "moonbit.d.ts"],
];

const CORE_EXTRA_FILES = [
  "scripts/verify-moonbit.mjs",
  "scripts/moonbit-build-lib.mjs",
  "scripts/formal-coverage.mjs",
  "scripts/check-formal-verification-hygiene.mjs",
  "scripts/check-declarative-control-invariants.mjs",
  "scripts/coverage-ratchet.json",
  "scripts/cli-entrypoint.mjs",
];

const COLOCATED_EXTRA_FILES = [
  "scripts/verify-moonbit.mjs",
  "scripts/moonbit-build-lib.mjs",
];

function normalizeText(raw) {
  return raw.replace(/\r\n/gu, "\n");
}

async function probeToolVersion(cmd, args, env) {
  try {
    const { stdout } = await execFileAsync(cmd, args, { env, maxBuffer: 1024 * 1024 });
    return stdout.trim();
  } catch {
    return "";
  }
}

async function verifyCoreMbt({ writeMode, checkMode, env }) {
  const logs = [];
  const runMoon = (args) =>
    runMoonCommand(args, { cwd: mbtDir, env, label: "packages/core-mbt/mbt", logs });

  await runMoon(["check", "--deny-warn"]);
  await runMoon(["coverage", "clean"]);
  await runMoon(["test", "--enable-coverage"]);
  const covSummaryRaw = await runMoon(["coverage", "report", "-f", "summary"]);
  const witness = parseMoonCoverageSummary(covSummaryRaw);
  await runMoon(["prove", "--deny-warn"]);

  // Verify formal coverage invariants (non-vacuity via Z3, struct field COI, witness ratchet).
  const parsedPkg = parseMoonBitPackage(mbtDir);
  const testSrc = fs.readFileSync(path.join(mbtDir, "core_test.mbt"), "utf8");
  const contracts = analyzeContractCompleteness(parsedPkg, testSrc);
  const vacuity = checkPreconditionVacuity(parsedPkg, { env });
  const ratchetRaw = readOptionalUtf8(path.join(rootDir, "scripts", "coverage-ratchet.json"));
  if (ratchetRaw !== null) {
    const ratchet = JSON.parse(ratchetRaw);
    const f = ratchet.formal;
    const errs = [];
    if (contracts.tautologyEnsures.length > f.maxTautologyEnsures) {
      errs.push(`tautology postconditions=${contracts.tautologyEnsures.length} > max ${f.maxTautologyEnsures}`);
    }
    if (contracts.structFieldConstraintPct < f.minStructFieldConstraintPct) {
      errs.push(`struct COI=${contracts.structFieldConstraintPct}% < min ${f.minStructFieldConstraintPct}%`);
    }
    if (contracts.publicWitnessPct < f.minPublicWitnessPct) {
      errs.push(`public witness=${contracts.publicWitnessPct}% < min ${f.minPublicWitnessPct}%`);
    }
    if (!vacuity.z3Available) {
      errs.push("Z3 solver unavailable for vacuity check (fail closed)");
    } else if (
      vacuity.vacuousFunctions.length > 0 ||
      vacuity.unknownFunctions.length > 0 ||
      vacuity.skippedFunctions.length > 0 ||
      vacuity.satFunctions !== vacuity.constrainedFunctions
    ) {
      errs.push(
        `precondition non-vacuity failed: sat=${vacuity.satFunctions}/${vacuity.constrainedFunctions} unsat=[${vacuity.vacuousFunctions.join(",")}] unknown=[${vacuity.unknownFunctions.join(",")}] skipped=[${vacuity.skippedFunctions.join(",")}]`,
      );
    }
    if (witness.branchCoveragePct < f.minWitnessBranchCoveragePct) {
      errs.push(`witness branch coverage=${witness.branchCoveragePct}% < min ${f.minWitnessBranchCoveragePct}%`);
    }
    if (errs.length > 0) {
      const wrapped = new Error(
        `Formal verification coverage ratchet failed inside moon:check:\n${errs.map((e) => `  - ${e}`).join("\n")}`,
      );
      wrapped.output = logs.join("");
      throw wrapped;
    }
  }
  logs.push(
    `Formal coverage: contracts=${contracts.functionalContractPct}% | struct-COI=${contracts.structFieldConstraintPct}% | vacuity=${vacuity.satFunctions}/${vacuity.checkedFunctions} SAT | witness=${witness.coveredBranches}/${witness.totalBranches} (${witness.branchCoveragePct}%)\n`,
  );

  await runMoon(["build", "--target", "js", "--release"]);

  fs.mkdirSync(generatedDir, { recursive: true });
  const drifted = [];
  for (const [srcName, dstName] of ARTIFACTS) {
    const srcPath = path.join(buildOutDir, srcName);
    const dstPath = path.join(generatedDir, dstName);
    let content = normalizeText(fs.readFileSync(srcPath, "utf8"));
    if (dstName === "core.js") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    } else if (dstName === "core.d.ts") {
      content = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${content}`;
    }
    if (writeMode) {
      writeFileAtomically(dstPath, content);
    } else if (checkMode) {
      const existingRaw = readOptionalUtf8(dstPath);
      const existing = existingRaw === null ? null : normalizeText(existingRaw);
      if (existing !== content) drifted.push(path.relative(rootDir, dstPath).replace(/\\/gu, "/"));
    }
  }
  return { drifted, output: logs.join("") };
}

function resolveMoonConcurrency() {
  const override = Number.parseInt(process.env.XMATRIX_MOONBIT_CONCURRENCY || "", 10);
  if (Number.isSafeInteger(override) && override > 0) return override;
  const cpus = os.availableParallelism?.() || os.cpus().length || 2;
  return Math.max(1, Math.min(4, cpus));
}

async function main() {
  const writeMode = process.argv.includes("--write");
  const checkMode = process.argv.includes("--check") || !writeMode;
  const proverEnv = buildProverEnv();
  const coLocated = discoverCoLocatedMoonBitPackages(rootDir);

  const allTasks = [
    {
      id: "packages/core-mbt",
      kind: "core",
      mbtDir,
      generatedDir,
      requiresZ3: true,
      extraFiles: CORE_EXTRA_FILES,
      weight: Number.MAX_SAFE_INTEGER,
    },
    ...coLocated.map((pkgInfo) => ({
      id: pkgInfo.relPkg,
      kind: "colocated",
      pkgInfo,
      mbtDir: pkgInfo.mbtDir,
      generatedDir: pkgInfo.generatedDir,
      requiresZ3: false,
      extraFiles: COLOCATED_EXTRA_FILES,
      weight: countMoonBitSourceFiles(pkgInfo.mbtDir),
    })),
  ];

  const cacheConfig = checkMode && !writeMode
    ? resolveMoonBitCacheConfig(process.env)
    : { enabled: false, cacheFile: null, canRead: false, canWrite: false };
  const existingCache = cacheConfig.enabled ? loadMoonBitPassCache(cacheConfig.cacheFile) : new Map();
  const computedHashes = new Map();
  let tasksToRun = allTasks;

  if (cacheConfig.enabled) {
    const [moonVersion, z3Version] = await Promise.all([
      probeToolVersion("moon", ["version"], proverEnv),
      probeToolVersion("z3", ["--version"], proverEnv),
    ]);
    const uncached = [];
    let cachedCount = 0;
    for (const task of allTasks) {
      const digest = hashMoonBitRootInputs(rootDir, task, {
        moonVersion,
        z3Version,
        extraFiles: task.extraFiles,
      });
      if (digest !== null) computedHashes.set(task.id, digest);
      if (cacheConfig.canRead && digest !== null && existingCache.get(task.id) === digest) {
        cachedCount += 1;
      } else {
        uncached.push(task);
      }
    }
    tasksToRun = uncached;
    console.log(
      `[moon:check] content cache: ${cachedCount}/${allTasks.length} root(s) unchanged, ${tasksToRun.length} to verify`,
    );
  }

  // Schedule heaviest MoonBit roots first (core-mbt Z3 prove + largest co-located
  // domain) across bounded workers so independent roots overlap cleanly.
  const orderedTasks = [...tasksToRun].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  const concurrency = resolveMoonConcurrency();
  const drifted = [];

  try {
    const results = await runWithConcurrency(orderedTasks, concurrency, async (task) => {
      if (task.kind === "core") {
        const res = await verifyCoreMbt({ writeMode, checkMode, env: proverEnv });
        return { task, ...res };
      }
      const res = await verifyOrBuildCoLocatedMoonBitPackage(rootDir, task.pkgInfo, {
        writeMode,
        env: proverEnv,
      });
      return { task, ...res };
    });

    for (const res of results) {
      if (res.output) process.stdout.write(res.output.endsWith("\n") ? res.output : `${res.output}\n`);
      if (res.task.kind === "colocated") {
        console.log(
          `MoonBit domain package ${res.task.pkgInfo.relMbtDir}: ${res.packageCount} foreign_library bundle(s) ${writeMode ? "built" : "verified"}.`,
        );
      }
      drifted.push(...res.drifted);
    }
  } catch (error) {
    if (error?.output) {
      process.stderr.write(error.output.endsWith("\n") ? error.output : `${error.output}\n`);
    }
    console.error(error?.message ?? error);
    process.exit(1);
  }

  if (drifted.length > 0) {
    console.error("MoonBit generated artifacts are out of date:");
    for (const file of drifted) console.error(`  - ${file}`);
    console.error("Run `pnpm run moon:build` to regenerate MoonBit artifacts.");
    process.exit(1);
  }

  // A proof cache hit does not exempt a domain from the output budget.
  if (checkMode) {
    for (const task of allTasks) console.log(checkMoonBitOutput(task));
  }

  if (cacheConfig.enabled && cacheConfig.canWrite && computedHashes.size > 0) {
    let changed = existingCache.size !== computedHashes.size;
    if (!changed) {
      for (const [id, digest] of computedHashes.entries()) {
        if (existingCache.get(id) !== digest) {
          changed = true;
          break;
        }
      }
    }
    if (changed) {
      saveMoonBitPassCache(cacheConfig.cacheFile, computedHashes);
    }
  }

  console.log(
    writeMode
      ? `OK: MoonBit core proved and ${allTasks.length} MoonBit module root(s) updated.`
      : `OK: MoonBit core proved and ${allTasks.length} MoonBit module root(s) verified with zero drift.`,
  );
}

await main();
