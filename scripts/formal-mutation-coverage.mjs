#!/usr/bin/env node
/**
 * Mutation-Based Formal Verification Coverage Engine (`pnpm run coverage:formal:mutation`).
 *
 * Injects deterministic semantic faults into MoonBit function bodies (never into
 * `where { proof_require / proof_ensure }` specs) and runs `moon prove` in isolated
 * temporary sandboxes to measure the **Formal Mutation Kill Rate**:
 *
 *   - KILLED   : Z3 (`moon prove`) rejects the mutant -> the formal spec caught the bug.
 *   - SURVIVED : Z3 (`moon prove`) still accepts the mutant -> spec blind spot / weak ensure.
 *
 * Uses minimal transitive `.mbt` dependency slicing per module so each mutant
 * proves in ~0.3-1.5s instead of re-proving all 58 modules, with parallel workers.
 *
 * Usage:
 *   node scripts/formal-mutation-coverage.mjs [--module <name.mbt>] [--sample <N>] [--all] [--jobs <J>] [--json]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { findMatchingDelimiter } from "./check-formal-verification-hygiene.mjs";
import { buildProverEnv, parseMoonBitPackage, roundPct } from "./formal-coverage.mjs";

const MUTATION_RULES = [
  { kind: "rel-lt-le", pattern: /(?<![<=-])<(?![<=])/gu, replace: "<=" },
  { kind: "rel-le-lt", pattern: /<=/gu, replace: "<" },
  { kind: "rel-gt-ge", pattern: /(?<![>=-])>(?![>=])/gu, replace: ">=" },
  { kind: "rel-ge-gt", pattern: />=/gu, replace: ">" },
  { kind: "eq-neq", pattern: /==/gu, replace: "!=" },
  { kind: "neq-eq", pattern: /!=/gu, replace: "==" },
  { kind: "and-or", pattern: /&&/gu, replace: "||" },
  { kind: "or-and", pattern: /\|\|/gu, replace: "&&" },
  { kind: "bool-true-false", pattern: /\btrue\b/gu, replace: "false" },
  { kind: "bool-false-true", pattern: /\bfalse\b/gu, replace: "true" },
];

/**
 * Find byte ranges of comments and string literals in MoonBit source so mutations
 * only target executable code tokens.
 */
function buildProtectedRanges(source) {
  const ranges = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] === "/" && source[i + 1] === "/") {
      const start = i;
      while (i < source.length && source[i] !== "\n") i += 1;
      ranges.push([start, i]);
      continue;
    }
    if (source[i] === "\"") {
      const start = i;
      i += 1;
      while (i < source.length) {
        if (source[i] === "\\") {
          i += 2;
          continue;
        }
        if (source[i] === "\"") {
          i += 1;
          break;
        }
        i += 1;
      }
      ranges.push([start, i]);
      continue;
    }
    i += 1;
  }
  return ranges;
}

function isProtected(index, ranges) {
  for (const [start, end] of ranges) {
    if (index >= start && index < end) return true;
    if (start > index) break;
  }
  return false;
}

/**
 * Generate deterministic semantic mutants inside executable function bodies of one `.mbt` file.
 * Automatically skips `where { ... }` blocks (specs & loop invariants) and comments/strings.
 */
/** @testonly */
export function generateMutantsForSource(fileName, source) {
  const protectedRanges = buildProtectedRanges(source);
  const mutants = [];
  const fnRe = /\b(?:pub\s+)?fn\s+([a-zA-Z0-9_]+)\s*\([\s\S]*?\)\s*->\s*[A-Za-z0-9_[\]]+\s*(where\s*\{)?/gu;
  let m;
  while ((m = fnRe.exec(source)) !== null) {
    if (isProtected(m.index, protectedRanges)) continue;
    const fnName = m[1];
    const hasWhere = Boolean(m[2]);
    let bodyOpen = -1;
    if (hasWhere) {
      const whereOpen = m.index + m[0].length - 1;
      const whereClose = findMatchingDelimiter(source, whereOpen, "{", "}", "\"");
      if (whereClose === -1) continue;
      bodyOpen = source.indexOf("{", whereClose + 1);
    } else {
      bodyOpen = source.indexOf("{", m.index + m[0].length);
    }
    if (bodyOpen === -1) continue;
    const bodyClose = findMatchingDelimiter(source, bodyOpen, "{", "}", "\"");
    if (bodyClose === -1) continue;

    // Also skip nested `where { proof_invariant ... }` blocks inside loops.
    const nestedWhereRanges = [];
    const loopWhereRe = /\bwhere\s*\{/gu;
    loopWhereRe.lastIndex = bodyOpen + 1;
    let wm;
    while ((wm = loopWhereRe.exec(source)) !== null && wm.index < bodyClose) {
      const open = wm.index + wm[0].length - 1;
      const close = findMatchingDelimiter(source, open, "{", "}", "\"");
      if (close !== -1) nestedWhereRanges.push([open, close + 1]);
    }
    const skipRanges = [...protectedRanges, ...nestedWhereRanges].sort((a, b) => a[0] - b[0]);

    const bodySlice = source.slice(bodyOpen + 1, bodyClose);
    const bodyOffset = bodyOpen + 1;

    for (const rule of MUTATION_RULES) {
      rule.pattern.lastIndex = 0;
      let hit;
      while ((hit = rule.pattern.exec(bodySlice)) !== null) {
        const absIndex = bodyOffset + hit.index;
        if (isProtected(absIndex, skipRanges)) continue;
        // Skip arrow `=>` and type/struct annotations.
        if (hit[0] === ">" && source[absIndex - 1] === "=") continue;
        if (hit[0] === ">" && source[absIndex - 1] === "-") continue;
        const line = source.slice(0, absIndex).split("\n").length;
        const mutatedSource =
          source.slice(0, absIndex) + rule.replace + source.slice(absIndex + hit[0].length);
        mutants.push({
          id: `${fileName}:${line}:${fnName}:${rule.kind}@${absIndex}`,
          file: fileName,
          fnName,
          line,
          kind: rule.kind,
          original: hit[0],
          replacement: rule.replace,
          mutatedSource,
        });
      }
    }
  }
  return mutants;
}

/**
 * Compute minimal transitive `.mbt` file dependency closure for a target module so
 * `moon prove` only needs to prove the target module and its dependencies.
 */
function computeModuleClosure(targetFile, parsedPkg) {
  const symbolOwner = new Map();
  for (const fn of parsedPkg.functions) {
    symbolOwner.set(fn.name, fn.file);
  }
  for (const [fileName, src] of parsedPkg.fileSources.entries()) {
    for (const sm of src.matchAll(/\bpub(?:\(all\))?\s+struct\s+([A-Z][a-zA-Z0-9_]*)/gu)) {
      symbolOwner.set(sm[1], fileName);
    }
    for (const cm of src.matchAll(/\b(?:pub\s+)?const\s+([A-Z0-9_]+)\s*:/gu)) {
      symbolOwner.set(cm[1], fileName);
    }
  }

  const visited = new Set([targetFile]);
  const queue = [targetFile];
  while (queue.length > 0) {
    const cur = queue.shift();
    const src = parsedPkg.fileSources.get(cur) || "";
    for (const [sym, owner] of symbolOwner.entries()) {
      if (visited.has(owner)) continue;
      if (new RegExp(`\\b${sym}\\b`, "u").test(src)) {
        visited.add(owner);
        queue.push(owner);
      }
    }
  }
  return [...visited].sort();
}

/**
 * Deterministically select a stratified sample across modules so every module gets
 * representation when running with `--sample <N>`.
 */
/** @testonly */
export function selectStratifiedMutants(allMutants, maxSamples) {
  if (!Number.isFinite(maxSamples) || maxSamples <= 0 || allMutants.length <= maxSamples) {
    return allMutants;
  }
  const byFile = new Map();
  for (const mutant of allMutants) {
    if (!byFile.has(mutant.file)) byFile.set(mutant.file, []);
    byFile.get(mutant.file).push(mutant);
  }
  const files = [...byFile.keys()].sort();
  const selected = [];
  const cursors = new Map(files.map((f) => [f, 0]));
  while (selected.length < maxSamples) {
    let progressed = false;
    for (const f of files) {
      if (selected.length >= maxSamples) break;
      const list = byFile.get(f);
      const idx = cursors.get(f);
      if (idx < list.length) {
        selected.push(list[idx]);
        cursors.set(f, idx + 1);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return selected;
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

function isProverToolError(result) {
  const combined = `${result.stdout}\n${result.stderr}`;
  return /failed to locate any SMT solver|command not found|ENOENT|spawn error/iu.test(combined);
}

export function classifyMutationProof(evidence, targetFnName = null) {
  const summary = evidence?.summary ?? {};
  const failures = Array.isArray(evidence?.failures) ? evidence.failures : [];
  if ((summary.failure ?? 0) > 0 || (summary.oom ?? 0) > 0) {
    return { status: "tool_error", detail: JSON.stringify(summary) };
  }
  const ranZ3 =
    failures.length > 0 &&
    failures.every(
      (fl) =>
        Array.isArray(fl.attempts) &&
        fl.attempts.some((a) => typeof a?.prover === "string" && /z3/iu.test(a.prover)),
    );
  if (!ranZ3) {
    return { status: "tool_error", detail: "no Z3 prover attempt recorded" };
  }
  const hasConfirmedCounterexample =
    (summary.invalid ?? 0) > 0 ||
    failures.some((fl) => typeof fl.result === "string" && /\(sat\)/iu.test(fl.result));
  if (hasConfirmedCounterexample) {
    return { status: "killed", reason: "counterexample" };
  }
  if ((summary.timeout ?? 0) > 0 || (summary.step_limit ?? 0) > 0) {
    const targetVcTimeout = Boolean(
      targetFnName &&
        failures.some(
          (fl) =>
            fl.goal === `${targetFnName}'vc` ||
            (typeof fl.goal === "string" && fl.goal.startsWith(`${targetFnName}'`)),
        ),
    );
    return { status: "inconclusive", targetVcTimeout };
  }
  // Why3 can record a successful Z3 invocation with no decision. Keep it
  // in the denominator and still run the witness, without claiming a kill.
  if (summary.unknown === failures.length &&
      failures.every((fl) => /^Unknown\s+\(unknown\)$/iu.test(fl.result))) {
    return { status: "inconclusive", reason: "unknown" };
  }
  return { status: "tool_error", detail: JSON.stringify(summary) };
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
    if (isProverToolError(check)) return { status: "tool_error", detail: check.stderr.trim() };
    if (check.code !== 0) return { status: "compile_error" };

    const prove = await runCommandAsync("moon", ["prove"], { cwd: sandbox, env, timeoutMs: 45_000 });
    if (prove.timedOut) return { status: "timeout" };
    if (isProverToolError(prove)) return { status: "tool_error", detail: prove.stderr.trim() };
    if (prove.code === 0) return { status: "survived" };

    // Read `_build/verif/core.proof.json` so tool failures, OOMs, and unrelated timeouts
    // never masquerade as formal kills. Note: MoonBit's Why3/Z3 backend emits `Unknown (sat)`
    // for boolean counterexamples and `Timeout` on the mutated function's VC for integer
    // counterexamples (due to quantified `Moonbit_builtin_prelude_Int` axioms); `invalid` is
    // reserved by Why3 for complete decision procedures.
    const reportPath = path.join(sandbox, "_build/verif/core.proof.json");
    if (fs.existsSync(reportPath)) {
      try {
        const evidence = JSON.parse(fs.readFileSync(reportPath, "utf8"));
        return classifyMutationProof(evidence, targetFnName);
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
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(sandbox, ent));
      }
    }
    if (mutant) {
      fs.writeFileSync(path.join(sandbox, mutant.file), mutant.mutatedSource, "utf8");
    }
    const res = await runCommandAsync("moon", ["test", "--test-failure-json"], {
      cwd: sandbox,
      env,
      timeoutMs: 30_000,
    });
    if (res.timedOut || isProverToolError(res)) {
      return { passed: false, assertionFailed: false };
    }
    if (res.code === 0) {
      return { passed: true, assertionFailed: false };
    }
    const combined = `${res.stdout}\n${res.stderr}`;
    const hasAssertionFailure =
      res.code === 2 &&
      combined.split(/\r?\n/u).some((line) => {
        if (!line.startsWith("{")) return false;
        try {
          const ev = JSON.parse(line);
          return typeof ev?.message === "string" && ev.message.includes(" FAILED: ");
        } catch {
          return false;
        }
      });
    return { passed: false, assertionFailed: hasAssertionFailure };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

async function runMutantInSandbox(mbtDir, closureFiles, mutant, env) {
  return runSandboxProve(
    mbtDir,
    closureFiles,
    new Map([[mutant.file, mutant.mutatedSource]]),
    env,
    mutant.fnName,
  );
}

async function runFormalMutationCoverage(repoRoot, options = {}) {
  const {
    modules = [],
    sample = 24,
    all = false,
    jobs = Math.max(1, Math.min(4, os.availableParallelism?.() || 4)),
  } = options;

  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const parsedPkg = parseMoonBitPackage(mbtDir);
  const env = buildProverEnv();

  const targetFiles =
    modules.length > 0
      ? parsedPkg.files.filter((f) => modules.includes(f) || modules.includes(f.replace(/\.mbt$/u, "")))
      : parsedPkg.files;

  const startedAt = Date.now();
  if (targetFiles.length === 0) {
    return {
      schemaVersion: 1,
      valid: false,
      invalidReason: `no matching MoonBit modules for filter [${modules.join(", ")}]`,
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      workers: 0,
      totalCandidateMutants: 0,
      evaluatedMutants: 0,
      killed: 0,
      survived: 0,
      timeouts: 0,
      toolErrors: 0,
      compileErrors: 0,
      baselineFailedModules: [],
      killRatePct: null,
      byModule: {},
      survivingMutants: [],
    };
  }

  const candidateMutants = [];
  for (const f of targetFiles) {
    candidateMutants.push(...generateMutantsForSource(f, parsedPkg.fileSources.get(f)));
  }

  const chosen = all ? candidateMutants : selectStratifiedMutants(candidateMutants, sample);
  const closures = new Map();
  for (const mutant of chosen) {
    if (!closures.has(mutant.file)) {
      closures.set(mutant.file, computeModuleClosure(mutant.file, parsedPkg));
    }
  }

  // Fail closed: prove every UNMUTATED baseline slice first so a broken/missing solver
  // can never inflate mutation kill rate.
  const baselineFailedModules = [];
  for (const [modFile, closureFiles] of closures.entries()) {
    const base = await runSandboxProve(mbtDir, closureFiles, new Map(), env);
    if (base.status !== "survived") {
      baselineFailedModules.push({ file: modFile, status: base.status, detail: base.detail || null });
    }
  }
  if (baselineFailedModules.length > 0) {
    return {
      schemaVersion: 1,
      valid: false,
      invalidReason: `unmutated baseline proof failed or solver unavailable for ${baselineFailedModules.length} module(s)`,
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      workers: 0,
      totalCandidateMutants: candidateMutants.length,
      evaluatedMutants: 0,
      killed: 0,
      survived: 0,
      timeouts: 0,
      toolErrors: baselineFailedModules.filter((b) => b.status === "tool_error").length,
      compileErrors: 0,
      baselineFailedModules,
      killRatePct: null,
      byModule: {},
      survivingMutants: [],
    };
  }

  // Also verify unmutated witness test suite baseline so pre-existing test failures
  // or compile errors in `core_test.mbt` can never be falsely attributed to a mutant.
  const witnessBaseline = await runWitnessTestInSandbox(mbtDir, null, env);
  const witnessBaselinePassed = witnessBaseline.passed;

  const outcomes = Array.from({ length: chosen.length });
  let cursor = 0;

  async function worker() {
    while (cursor < chosen.length) {
      const idx = cursor;
      cursor += 1;
      const mutant = chosen[idx];
      outcomes[idx] = await runMutantInSandbox(mbtDir, closures.get(mutant.file), mutant, env);
    }
  }

  const workerCount = Math.min(Math.max(1, jobs), Math.max(1, chosen.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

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

  async function checkWitnessForMutant(mutant) {
    if (!witnessBaselinePassed) return false;
    const outcome = await runWitnessTestInSandbox(mbtDir, mutant, env);
    if (outcome.assertionFailed) {
      killedByWitness += 1;
      byModule[mutant.file].killedByWitness += 1;
      return true;
    }
    return false;
  }

  for (let i = 0; i < chosen.length; i += 1) {
    const mutant = chosen[i];
    const outcome = outcomes[i];
    if (!byModule[mutant.file]) {
      byModule[mutant.file] = {
        killedBySolver: 0,
        killedByWitness: 0,
        proofInconclusive: 0,
        survived: 0,
        toolErrors: 0,
        compileErrors: 0,
      };
    }

    if (outcome.status === "killed") {
      killed += 1;
      byModule[mutant.file].killedBySolver += 1;
      await checkWitnessForMutant(mutant);
    } else if (outcome.status === "survived") {
      const witnessCaught = await checkWitnessForMutant(mutant);
      survived += 1;
      byModule[mutant.file].survived += 1;
      survivingMutants.push({
        id: mutant.id,
        file: mutant.file,
        fnName: mutant.fnName,
        line: mutant.line,
        kind: mutant.kind,
        change: `${mutant.original} -> ${mutant.replacement}`,
        caughtByWitness: witnessCaught,
      });
    } else if (outcome.status === "inconclusive" || outcome.status === "timeout") {
      proofInconclusive += 1;
      if (outcome.reason === "unknown") solverUnknown += 1;
      if (outcome.targetVcTimeout) targetVcTimeouts += 1;
      byModule[mutant.file].proofInconclusive += 1;
      await checkWitnessForMutant(mutant);
    } else if (outcome.status === "tool_error") {
      toolErrors += 1;
      byModule[mutant.file].toolErrors += 1;
    } else {
      compileErrors += 1;
      byModule[mutant.file].compileErrors += 1;
    }
  }

  // Timeouts / inconclusive proofs remain in the denominator so they NEVER inflate solver kill rate.
  const effectiveTotal = killed + survived + proofInconclusive;
  const valid = effectiveTotal > 0 && toolErrors === 0 && witnessBaselinePassed;
  return {
    schemaVersion: 1,
    valid,
    witnessBaselinePassed,
    invalidReason: valid
      ? null
      : !witnessBaselinePassed
        ? "unmutated witness test suite failed or did not compile"
        : toolErrors > 0
          ? `prover tool error on ${toolErrors} mutant(s)`
          : "0 effective mutants evaluated",
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    workers: workerCount,
    totalCandidateMutants: candidateMutants.length,
    evaluatedMutants: chosen.length,
    killed,
    killedBySolver: killed,
    killedByWitness,
    proofInconclusive,
    targetVcTimeouts,
    survived,
    solverUnknown,
    timeouts: proofInconclusive - solverUnknown,
    toolErrors,
    compileErrors,
    baselineFailedModules: [],
    killRatePct: valid ? roundPct(killed / effectiveTotal) : null,
    byModule,
    survivingMutants,
  };
}

function parseCliArgs(argv) {
  const modules = [];
  let sample = 24;
  let all = false;
  let json = false;
  let jobs = Math.max(1, Math.min(4, os.availableParallelism?.() || 4));
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--all") all = true;
    else if (arg === "--json") json = true;
    else if (arg === "--module" && argv[i + 1]) modules.push(argv[++i]);
    else if (arg === "--sample" && argv[i + 1]) sample = Number(argv[++i]);
    else if (arg === "--jobs" && argv[i + 1]) jobs = Number(argv[++i]);
  }
  return { modules, sample, all, json, jobs };
}

async function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const opts = parseCliArgs(process.argv.slice(2));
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
  console.log(
    `Evaluated: ${report.evaluatedMutants}/${report.totalCandidateMutants} candidate mutants (${report.workers} workers) in ${(report.durationMs / 1000).toFixed(1)}s`,
  );
  console.log(
    `Solver Counterexample Kills: ${report.killedBySolver} | Witness Caught: ${report.killedByWitness} | Proof Inconclusive: ${report.proofInconclusive} (unknown=${report.solverUnknown}, timeouts=${report.timeouts}, target-VC timeouts=${report.targetVcTimeouts}) | Survived: ${report.survived} | Tool errors: ${report.toolErrors} | Compile errors: ${report.compileErrors}`,
  );
  console.log(`Confirmed Solver Mutation Kill Rate: ${report.killRatePct}%`);
  if (report.survivingMutants.length > 0) {
    console.log("\nSurviving mutants (spec blind spots):");
    for (const s of report.survivingMutants.slice(0, 20)) {
      console.log(`  - ${s.file}:${s.line} ${s.fnName} (${s.kind}: ${s.change})`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
