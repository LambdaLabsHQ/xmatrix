#!/usr/bin/env node
/**
 * Mutation-Based Formal Verification Coverage Engine (`pnpm run coverage:formal:mutation`).
 *
 * Thin sandbox & `moon prove`/`moon test` runner shell delegating mutant
 * generation, transitive module slicing, stratified sampling, proof evidence
 * classification, and CLI parsing to `scripts/mbt/ci_and_gates_core`.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { buildProverEnv, parseMoonBitPackage, roundPct } from "./formal-coverage.mjs";
import {
  fmutClassifyMutationProofJson,
  fmutComputeModuleClosure,
  fmutGenerateMutantsJson,
  fmutHasWitnessAssertionFailure,
  fmutIsProverToolError,
  fmutParseCliArgsJson,
  fmutSelectStratifiedMutantsJson,
} from "./generated/scripts_bundle.js";

/** @testonly */
export function generateMutantsForSource(fileName, source) {
  return JSON.parse(fmutGenerateMutantsJson(fileName, source));
}

/** @testonly */
export function selectStratifiedMutants(allMutants, maxSamples) {
  if (!Number.isFinite(maxSamples) || maxSamples <= 0 || allMutants.length <= maxSamples) {
    return allMutants;
  }
  return JSON.parse(fmutSelectStratifiedMutantsJson(JSON.stringify(allMutants), Math.floor(maxSamples)));
}

export function classifyMutationProof(evidence, targetFnName = null) {
  return JSON.parse(
    fmutClassifyMutationProofJson(
      JSON.stringify(evidence ?? {}),
      Boolean(targetFnName),
      targetFnName ?? "",
    ),
  );
}

function runCommandAsync(cmd, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      if (stdout.length < 4096) stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 4096) stderr += chunk.toString();
    });
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        resolve({ code: -1, timedOut: true, stdout, stderr });
      }
    }, timeoutMs);
    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: 1, timedOut: false, stdout, stderr: err?.message || "spawn error" });
      }
    });
    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: code ?? 1, timedOut: false, stdout, stderr });
      }
    });
  });
}

async function runSandboxProve(mbtDir, closureFiles, overrides, env, targetFnName = null) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-fmut-"));
  try {
    fs.copyFileSync(path.join(mbtDir, "moon.mod"), path.join(sandbox, "moon.mod"));
    fs.copyFileSync(path.join(mbtDir, "moon.pkg"), path.join(sandbox, "moon.pkg"));
    for (const f of closureFiles) {
      const content = overrides.has(f) ? overrides.get(f) : fs.readFileSync(path.join(mbtDir, f), "utf8");
      fs.writeFileSync(path.join(sandbox, f), content, "utf8");
    }
    const check = await runCommandAsync("moon", ["check"], { cwd: sandbox, env, timeoutMs: 12_000 });
    if (check.timedOut) return { status: "timeout" };
    if (fmutIsProverToolError(check.stdout, check.stderr)) return { status: "tool_error", detail: check.stderr.trim() };
    if (check.code !== 0) return { status: "compile_error" };

    const prove = await runCommandAsync("moon", ["prove"], { cwd: sandbox, env, timeoutMs: 45_000 });
    if (prove.timedOut) return { status: "timeout" };
    if (fmutIsProverToolError(prove.stdout, prove.stderr)) return { status: "tool_error", detail: prove.stderr.trim() };
    if (prove.code === 0) return { status: "survived" };

    const reportPath = path.join(sandbox, "_build/verif/core.proof.json");
    if (fs.existsSync(reportPath)) {
      try {
        return classifyMutationProof(JSON.parse(fs.readFileSync(reportPath, "utf8")), targetFnName);
      } catch {
        return { status: "tool_error", detail: "unreadable core.proof.json" };
      }
    }
    return { status: "tool_error", detail: prove.stderr.trim() || "missing core.proof.json" };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

async function runWitnessTestInSandbox(mbtDir, mutant, env) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-fwit-"));
  try {
    for (const ent of fs.readdirSync(mbtDir)) {
      if (ent === "_build" || ent === "target") continue;
      const src = path.join(mbtDir, ent);
      if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(sandbox, ent));
    }
    if (mutant) fs.writeFileSync(path.join(sandbox, mutant.file), mutant.mutatedSource, "utf8");
    const res = await runCommandAsync("moon", ["test", "--test-failure-json"], { cwd: sandbox, env, timeoutMs: 30_000 });
    if (res.timedOut || fmutIsProverToolError(res.stdout, res.stderr)) return { passed: false, assertionFailed: false };
    if (res.code === 0) return { passed: true, assertionFailed: false };
    return { passed: false, assertionFailed: fmutHasWitnessAssertionFailure(res.code, `${res.stdout}\n${res.stderr}`) };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

async function runFormalMutationCoverage(repoRoot, options = {}) {
  const { modules = [], sample = 24, all = false, jobs = Math.max(1, Math.min(4, os.availableParallelism?.() || 4)) } = options;
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const parsedPkg = parseMoonBitPackage(mbtDir);
  const env = buildProverEnv();
  const targetFiles = modules.length > 0
    ? parsedPkg.files.filter((f) => modules.includes(f) || modules.includes(f.replace(/\.mbt$/u, "")))
    : parsedPkg.files;
  const startedAt = Date.now();
  const makeInvalid = (invalidReason, totalCandidateMutants, toolErrors, baselineFailedModules) => ({
    schemaVersion: 1, valid: false, invalidReason, generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt, workers: 0, totalCandidateMutants, evaluatedMutants: 0,
    killed: 0, survived: 0, timeouts: 0, toolErrors, compileErrors: 0,
    baselineFailedModules, killRatePct: null, byModule: {}, survivingMutants: [],
  });

  if (targetFiles.length === 0) return makeInvalid(`no matching MoonBit modules for filter [${modules.join(", ")}]`, 0, 0, []);

  const candidateMutants = targetFiles.flatMap((f) => generateMutantsForSource(f, parsedPkg.fileSources.get(f)));
  const chosen = all ? candidateMutants : selectStratifiedMutants(candidateMutants, sample);
  const filesJson = JSON.stringify(Object.fromEntries(parsedPkg.fileSources.entries()));
  const fnOwnersJson = JSON.stringify(Object.fromEntries(parsedPkg.functions.map((fn) => [fn.name, fn.file])));
  const closures = new Map();
  for (const mutant of chosen) {
    if (!closures.has(mutant.file)) closures.set(mutant.file, fmutComputeModuleClosure(mutant.file, filesJson, fnOwnersJson));
  }

  const baselineFailedModules = [];
  for (const [modFile, closureFiles] of closures.entries()) {
    const base = await runSandboxProve(mbtDir, closureFiles, new Map(), env);
    if (base.status !== "survived") baselineFailedModules.push({ file: modFile, status: base.status, detail: base.detail || null });
  }
  if (baselineFailedModules.length > 0) {
    return makeInvalid(
      `unmutated baseline proof failed or solver unavailable for ${baselineFailedModules.length} module(s)`,
      candidateMutants.length,
      baselineFailedModules.filter((b) => b.status === "tool_error").length,
      baselineFailedModules,
    );
  }

  const witnessBaselinePassed = (await runWitnessTestInSandbox(mbtDir, null, env)).passed;
  const outcomes = Array.from({ length: chosen.length });
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, jobs), Math.max(1, chosen.length));
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (cursor < chosen.length) {
      const idx = cursor++;
      const mutant = chosen[idx];
      outcomes[idx] = await runSandboxProve(mbtDir, closures.get(mutant.file), new Map([[mutant.file, mutant.mutatedSource]]), env, mutant.fnName);
    }
  }));

  let killed = 0;
  let killedByWitness = 0;
  let survived = 0;
  let proofInconclusive = 0;
  let targetVcTimeouts = 0;
  let solverUnknown = 0;
  let toolErrors = 0;
  let compileErrors = 0;
  const survivingMutants = [];
  const byModule = {};

  async function checkWitness(mutant) {
    if (!witnessBaselinePassed) return false;
    if ((await runWitnessTestInSandbox(mbtDir, mutant, env)).assertionFailed) {
      killedByWitness += 1;
      byModule[mutant.file].killedByWitness += 1;
      return true;
    }
    return false;
  }

  for (let i = 0; i < chosen.length; i += 1) {
    const mutant = chosen[i];
    const outcome = outcomes[i];
    byModule[mutant.file] ||= { killedBySolver: 0, killedByWitness: 0, proofInconclusive: 0, survived: 0, toolErrors: 0, compileErrors: 0 };
    if (outcome.status === "killed") {
      killed += 1;
      byModule[mutant.file].killedBySolver += 1;
      await checkWitness(mutant);
    } else if (outcome.status === "survived") {
      const witnessCaught = await checkWitness(mutant);
      survived += 1;
      byModule[mutant.file].survived += 1;
      survivingMutants.push({ id: mutant.id, file: mutant.file, fnName: mutant.fnName, line: mutant.line, kind: mutant.kind, change: `${mutant.original} -> ${mutant.replacement}`, caughtByWitness: witnessCaught });
    } else if (outcome.status === "inconclusive" || outcome.status === "timeout") {
      proofInconclusive += 1;
      if (outcome.reason === "unknown") solverUnknown += 1;
      if (outcome.targetVcTimeout) targetVcTimeouts += 1;
      byModule[mutant.file].proofInconclusive += 1;
      await checkWitness(mutant);
    } else if (outcome.status === "tool_error") {
      toolErrors += 1;
      byModule[mutant.file].toolErrors += 1;
    } else {
      compileErrors += 1;
      byModule[mutant.file].compileErrors += 1;
    }
  }

  const effectiveTotal = killed + survived + proofInconclusive;
  const valid = effectiveTotal > 0 && toolErrors === 0 && witnessBaselinePassed;
  return {
    schemaVersion: 1, valid, witnessBaselinePassed,
    invalidReason: valid ? null : !witnessBaselinePassed ? "unmutated witness test suite failed or did not compile" : toolErrors > 0 ? `prover tool error on ${toolErrors} mutant(s)` : "0 effective mutants evaluated",
    generatedAt: new Date().toISOString(), durationMs: Date.now() - startedAt, workers: workerCount,
    totalCandidateMutants: candidateMutants.length, evaluatedMutants: chosen.length,
    killed, killedBySolver: killed, killedByWitness, proofInconclusive, targetVcTimeouts,
    survived, solverUnknown, timeouts: proofInconclusive - solverUnknown, toolErrors, compileErrors,
    baselineFailedModules: [], killRatePct: valid ? roundPct(killed / effectiveTotal) : null, byModule, survivingMutants,
  };
}

async function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const defaultJobs = Math.max(1, Math.min(4, os.availableParallelism?.() || 4));
  const opts = JSON.parse(fmutParseCliArgsJson(process.argv.slice(2), defaultJobs));
  const report = await runFormalMutationCoverage(repoRoot, opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (!report.valid) process.exit(1);
    return;
  }
  console.log("=== xMatrix Formal Mutation Coverage (Z3 Spec Kill Rate) ===");
  if (!report.valid) {
    console.error(`INVALID RESULT (fail closed): ${report.invalidReason}`);
    process.exit(1);
  }
  console.log(`Evaluated: ${report.evaluatedMutants}/${report.totalCandidateMutants} candidate mutants (${report.workers} workers) in ${(report.durationMs / 1000).toFixed(1)}s`);
  console.log(`Solver Counterexample Kills: ${report.killedBySolver} | Witness Caught: ${report.killedByWitness} | Proof Inconclusive: ${report.proofInconclusive} (unknown=${report.solverUnknown}, timeouts=${report.timeouts}, target-VC timeouts=${report.targetVcTimeouts}) | Survived: ${report.survived} | Tool errors: ${report.toolErrors} | Compile errors: ${report.compileErrors}`);
  console.log(`Confirmed Solver Mutation Kill Rate: ${report.killRatePct}%`);
  if (report.survivingMutants.length > 0) {
    console.log("\nSurviving mutants (spec blind spots):");
    for (const s of report.survivingMutants.slice(0, 20)) console.log(`  - ${s.file}:${s.line} ${s.fnName} (${s.kind}: ${s.change})`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
