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
    const child = spawn(cmd, args, { cwd, env, stdio: "ignore" });
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        resolve({ code: -1, timedOut: true });
      }
    }, timeoutMs);
    child.on("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: 1, timedOut: false });
      }
    });
    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: code ?? 1, timedOut: false });
      }
    });
  });
}

async function runMutantInSandbox(mbtDir, closureFiles, mutant, env) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-fmut-"));
  try {
    fs.copyFileSync(path.join(mbtDir, "moon.mod"), path.join(sandbox, "moon.mod"));
    fs.copyFileSync(path.join(mbtDir, "moon.pkg"), path.join(sandbox, "moon.pkg"));
    for (const f of closureFiles) {
      const content = f === mutant.file ? mutant.mutatedSource : fs.readFileSync(path.join(mbtDir, f), "utf8");
      fs.writeFileSync(path.join(sandbox, f), content, "utf8");
    }

    // First verify the mutant compiles cleanly; type/syntax errors are excluded from formal kill rate.
    const check = await runCommandAsync("moon", ["check"], { cwd: sandbox, env, timeoutMs: 12_000 });
    if (check.code !== 0) return { status: "compile_error" };

    // Now run Z3 `moon prove`: failure/timeout => KILLED by formal spec; success => SURVIVED!
    const prove = await runCommandAsync("moon", ["prove"], { cwd: sandbox, env, timeoutMs: 15_000 });
    return { status: prove.code === 0 ? "survived" : "killed" };
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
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

  const startedAt = Date.now();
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
  let survived = 0;
  let compileErrors = 0;
  const survivingMutants = [];
  const byModule = {};

  for (let i = 0; i < chosen.length; i += 1) {
    const mutant = chosen[i];
    const outcome = outcomes[i];
    if (!byModule[mutant.file]) byModule[mutant.file] = { killed: 0, survived: 0, compileErrors: 0 };

    if (outcome.status === "killed") {
      killed += 1;
      byModule[mutant.file].killed += 1;
    } else if (outcome.status === "survived") {
      survived += 1;
      byModule[mutant.file].survived += 1;
      survivingMutants.push({
        id: mutant.id,
        file: mutant.file,
        fnName: mutant.fnName,
        line: mutant.line,
        kind: mutant.kind,
        change: `${mutant.original} -> ${mutant.replacement}`,
      });
    } else {
      compileErrors += 1;
      byModule[mutant.file].compileErrors += 1;
    }
  }

  const effectiveTotal = killed + survived;
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    workers: workerCount,
    totalCandidateMutants: candidateMutants.length,
    evaluatedMutants: chosen.length,
    killed,
    survived,
    compileErrors,
    killRatePct: effectiveTotal > 0 ? roundPct(killed / effectiveTotal) : 100,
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
    return;
  }

  console.log("=== xMatrix Formal Mutation Coverage (Z3 Spec Kill Rate) ===");
  console.log(
    `Evaluated: ${report.evaluatedMutants}/${report.totalCandidateMutants} candidate mutants (${report.workers} workers) in ${(report.durationMs / 1000).toFixed(1)}s`,
  );
  console.log(
    `Killed: ${report.killed} | Survived: ${report.survived} | Compile errors (excluded): ${report.compileErrors}`,
  );
  console.log(`Formal Mutation Kill Rate: ${report.killRatePct}%`);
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
