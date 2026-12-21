#!/usr/bin/env node
/**
 * Five-Dimensional Formal Verification Coverage (FVC) Engine for xMatrix.
 *
 * Measures depth and breadth of formal verification on `packages/core-mbt`:
 *   1. Contract Completeness & COI: functional postconditions (zero tautologies),
 *      return-struct field constraint coverage, parameter COI, loop invariants.
 *   2. Precondition Non-Vacuity (Z3 SMT-LIB2): proves `∃ inputs. proof_require(inputs)`
 *      is SAT for every constrained function so no proof passes vacuously.
 *   3. Witness Reachability Coverage: `moon test --enable-coverage` branch coverage
 *      + public function witness presence in `core_test.mbt`.
 *   4. Production Wiring Coverage: classifies every `#export_name` into wired-to-prod,
 *      internal-helper, theorem-lemma, or orphan-export.
 *   5. Codebase Formal Share & Pure-Logic Backlog: measures formally verified SLOC vs
 *      unformalized pure-logic candidates and I/O/UI shells across `packages/` & `apps/`.
 *
 * Usage:
 *   node scripts/formal-coverage.mjs [--json] [--with-witness] [--check-ratchet]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { stripComments, walkFiles } from "./check-declarative-control-invariants.mjs";
import {
  extractMoonBitStructs,
  extractWhereClauses,
  findMatchingDelimiter,
  isProductionSourceCandidate,
  isTautologyEnsureExpr,
  scanMoonBitFormalHygiene,
} from "./check-formal-verification-hygiene.mjs";
import { isCliMain } from "./cli-entrypoint.mjs";

export const COVERAGE_SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "generated",
  "_build",
  ".next",
  "target",
  "out",
  ".turbo",
  "vendor",
  "coverage",
  "artifacts",
]);
const SKIP_DIRS = COVERAGE_SKIP_DIRS;

const VENDORED_SUBPATHS = [
  "/apps/chrome-extension/snapshot/playwright/",
];

export function isVendoredThirdPartyPath(fullPath) {
  const norm = fullPath.replace(/\\/gu, "/");
  return VENDORED_SUBPATHS.some((seg) => norm.includes(seg));
}
const THEOREM_NAME_RE = /(?:_holds|_delta|_is_exclusive|_beats_[a-z0-9_]+)$/u;
const IO_OR_UI_IMPORT_RE =
  /from\s+["'](?:react|react-dom|next\/|node:|pg|ws|ioredis|electron|@playwright|@opentelemetry|@sentry|lucide-react|prosemirror-|@tiptap\/|radix-ui|@radix-ui\/)/u;
const IO_OR_UI_RUNTIME_RE =
  /\b(?:fetch\s*\(|document\.|window\.|localStorage|sessionStorage|indexedDB|process\.env|fs\.|child_process|WebSocket|EventSource|SQL|CREATE\s+TABLE|SELECT\s+[\s\S]{0,60}\s+FROM)\b/u;

export function buildProverEnv() {
  const home = process.env.HOME || "";
  const moonHome = process.env.MOON_HOME || path.join(home, ".moon");
  const extraPaths = [
    path.join(moonHome, "bin"),
    path.join(home, ".moon/bin"),
    path.join(home, ".cache/xmatrix/z3"),
    path.join(home, ".local/bin"),
  ].filter(Boolean);
  const currentPath = process.env.PATH || "";
  return {
    ...process.env,
    MOON_HOME: moonHome,
    PATH: [...extraPaths, currentPath].join(path.delimiter),
  };
}

/**
 * Count non-empty, non-comment source lines (SLOC) for TS/JS/MJS/CJS/MBT/RS.
 */
export function countExecutableSloc(source) {
  const clean = stripComments(source);
  let sloc = 0;
  for (const line of clean.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed === "{" || trimmed === "}" || trimmed === "};" || trimmed === ");") continue;
    sloc += 1;
  }
  return sloc;
}

// Internal helpers stay non-exported to satisfy `knip --production` reachability.

function parseParams(paramsRaw) {
  const params = [];
  const clean = stripComments(paramsRaw);
  for (const part of clean.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^([a-zA-Z0-9_]+)\s*:\s*([\s\S]+)$/u);
    if (m) {
      params.push({ name: m[1].trim(), type: m[2].trim() });
    }
  }
  return params;
}

/**
 * Parse all MoonBit structs and functions under `packages/core-mbt/mbt`.
 */
export function parseMoonBitPackage(mbtDir) {
  const files = walkFiles(mbtDir, (name) => name.endsWith(".mbt") && name !== "core_test.mbt", SKIP_DIRS).sort();
  const structs = new Map();
  const constants = new Map();
  const functions = [];
  const fileSources = new Map();

  for (const full of files) {
    const fileName = path.basename(full);
    const source = fs.readFileSync(full, "utf8");
    fileSources.set(fileName, source);
    for (const [name, fields] of extractMoonBitStructs(source)) {
      structs.set(name, fields);
    }
    // Extract module-level scalar integer/boolean constants for Z3 vacuity translation.
    for (const cm of source.matchAll(/^(?:pub\s+)?const\s+([A-Z][A-Z0-9_]*)\s*:\s*(Int|Int64|Bool)\s*=\s*([^\n/]+)/gmu)) {
      const name = cm[1].trim();
      const type = cm[2].trim();
      const rawVal = cm[3].trim();
      if (type === "Bool" && (rawVal === "true" || rawVal === "false")) {
        constants.set(name, { sort: "Bool", smt: rawVal });
      } else if (type === "Int" || type === "Int64") {
        const cleaned = rawVal.replace(/_/gu, "").replace(/L$/u, "");
        if (/^-?\d+$/u.test(cleaned)) {
          const smt = cleaned.startsWith("-") ? `(- ${cleaned.slice(1)})` : cleaned;
          constants.set(name, { sort: "Int", smt });
        } else if (/^0[xX][0-9a-fA-F]+$/u.test(cleaned)) {
          constants.set(name, { sort: "Int", smt: String(BigInt(cleaned)) });
        }
      }
    }
  }

  for (const [fileName, source] of fileSources.entries()) {
    const fnRe =
      /(?:(\/\/\/[^\n]*\n)*)(?:#export_name\("([^"]+)"\)\s*)?\b(pub\s+)?fn\s+([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\)\s*->\s*([A-Za-z0-9_[\]]+)\s*(where\s*\{)?/gu;
    let m;
    while ((m = fnRe.exec(source)) !== null) {
      const docBlock = m[1] || "";
      const exportName = m[2] || null;
      const isPublic = Boolean(m[3]);
      const fnName = m[4];
      const params = parseParams(m[5]);
      const returnType = m[6].trim();
      const hasWhere = Boolean(m[7]);

      let whereText = "";
      let bodyOpen = -1;
      if (hasWhere) {
        const whereOpen = m.index + m[0].length - 1;
        const whereClose = findMatchingDelimiter(source, whereOpen, "{", "}", "\"");
        if (whereClose === -1) continue;
        whereText = stripComments(source.slice(whereOpen + 1, whereClose));
        bodyOpen = source.indexOf("{", whereClose + 1);
      } else {
        bodyOpen = source.indexOf("{", m.index + m[0].length);
      }
      if (bodyOpen === -1) continue;
      const bodyClose = findMatchingDelimiter(source, bodyOpen, "{", "}", "\"");
      if (bodyClose === -1) continue;

      const bodyText = stripComments(source.slice(bodyOpen + 1, bodyClose));
      const clauses = hasWhere ? extractWhereClauses(whereText) : [];
      const requires = clauses.filter((c) => c.kind === "proof_require").map((c) => c.expr);
      const ensures = clauses.filter((c) => c.kind === "proof_ensure").map((c) => c.expr);
      const bodyInvariants = (bodyText.match(/\bproof_invariant\b/gu) || []).length;
      const bodyYields = (bodyText.match(/\bproof_yield\b/gu) || []).length;

      const line = source.slice(0, m.index).split("\n").length;
      const isTheoremLemma =
        THEOREM_NAME_RE.test(fnName) || /@formal-theorem\b/u.test(docBlock);

      functions.push({
        file: fileName,
        line,
        name: fnName,
        exportName,
        isPublic,
        isTheoremLemma,
        params,
        returnType,
        hasWhere,
        requires,
        ensures,
        bodyInvariants,
        bodyYields,
        bodyText,
      });
    }
  }

  return { files: [...fileSources.keys()], fileSources, structs, constants, functions };
}

/**
 * Translate a quantifier-free MoonBit boolean/integer precondition expression into SMT-LIB2.
 * Returns null if the expression contains syntax outside the supported QF_LIA subset.
 */
function moonBitExprToSmt(expr, varDecls, structs, constants = new Map()) {
  const tokens = tokenizeMbtExpr(expr);
  if (!tokens) return null;
  let pos = 0;

  function peek() {
    return tokens[pos] || null;
  }
  function next() {
    return tokens[pos++] || null;
  }

  function parseExpr() {
    return parseOr();
  }

  function parseOr() {
    let left = parseAnd();
    if (!left) return null;
    while (peek()?.value === "||") {
      next();
      const right = parseAnd();
      if (!right) return null;
      left = `(or ${left} ${right})`;
    }
    return left;
  }

  function parseAnd() {
    let left = parseEq();
    if (!left) return null;
    while (peek()?.value === "&&") {
      next();
      const right = parseEq();
      if (!right) return null;
      left = `(and ${left} ${right})`;
    }
    return left;
  }

  function parseEq() {
    let left = parseCmp();
    if (!left) return null;
    while (peek()?.value === "==" || peek()?.value === "!=") {
      const op = next().value;
      const right = parseCmp();
      if (!right) return null;
      left = op === "==" ? `(= ${left} ${right})` : `(not (= ${left} ${right}))`;
    }
    return left;
  }

  function parseCmp() {
    let left = parseAdd();
    if (!left) return null;
    while (["<", "<=", ">", ">="].includes(peek()?.value)) {
      const op = next().value;
      const right = parseAdd();
      if (!right) return null;
      left = `(${op} ${left} ${right})`;
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    if (!left) return null;
    while (peek()?.value === "+" || peek()?.value === "-") {
      const op = next().value;
      const right = parseMul();
      if (!right) return null;
      left = `(${op} ${left} ${right})`;
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    if (!left) return null;
    while (peek()?.value === "*") {
      next();
      const right = parseUnary();
      if (!right) return null;
      left = `(* ${left} ${right})`;
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.value === "!") {
      next();
      const inner = parseUnary();
      return inner ? `(not ${inner})` : null;
    }
    if (peek()?.value === "-") {
      next();
      const inner = parseUnary();
      return inner ? `(- ${inner})` : null;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return null;
    if (tok.value === "if") {
      next();
      const cond = parseExpr();
      if (!cond || next()?.value !== "{") return null;
      const thenBranch = parseExpr();
      if (!thenBranch || next()?.value !== "}") return null;
      if (next()?.value !== "else" || next()?.value !== "{") return null;
      const elseBranch = parseExpr();
      if (!elseBranch || next()?.value !== "}") return null;
      return `(ite ${cond} ${thenBranch} ${elseBranch})`;
    }
    if (tok.value === "(") {
      next();
      const inner = parseExpr();
      if (!inner || next()?.value !== ")") return null;
      return inner;
    }
    if (tok.type === "num") {
      next();
      return tok.value;
    }
    if (tok.value === "true" || tok.value === "false") {
      next();
      return tok.value;
    }
    if (tok.type === "ident") {
      let name = next().value;
      if (peek()?.value === ".") {
        next();
        const prop = next();
        if (!prop || prop.type !== "ident") return null;
        if (prop.value === "length" && peek()?.value === "(") {
          next();
          if (next()?.value !== ")") return null;
          const lenVar = `${name}__len`;
          varDecls.set(lenVar, { sort: "Int", nonNegative: true });
          return lenVar;
        }
        const fieldVar = `${name}__${prop.value}`;
        const baseDecl = varDecls.get(name);
        let fieldSort = "Int";
        let fieldMbtType = "Int";
        if (baseDecl && structs.has(baseDecl.mbtType)) {
          const f = structs.get(baseDecl.mbtType).find((entry) => entry.name === prop.value);
          if (f) {
            fieldMbtType = f.type;
            if (f.type === "Bool") fieldSort = "Bool";
          }
        }
        varDecls.set(fieldVar, { sort: fieldSort, mbtType: fieldMbtType, nonNegative: false });
        return fieldVar;
      }
      if (!varDecls.has(name)) {
        if (constants.has(name)) {
          return constants.get(name).smt;
        }
        return null;
      }
      return name;
    }
    return null;
  }

  const smt = parseExpr();
  if (!smt || pos !== tokens.length) return null;
  return smt;
}

function tokenizeMbtExpr(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/u.test(ch)) {
      i += 1;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (["&&", "||", "==", "!=", "<=", ">="].includes(two)) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    if ("()+-*<>!.,{}".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (/[0-9]/u.test(ch)) {
      let j = i;
      if (expr.slice(i, i + 2) === "0x" || expr.slice(i, i + 2) === "0X") {
        j += 2;
        while (j < expr.length && /[0-9a-fA-F_]/u.test(expr[j])) j += 1;
        const hex = expr.slice(i + 2, j).replace(/_/gu, "");
        if (expr[j] === "L") j += 1;
        tokens.push({ type: "num", value: String(BigInt(`0x${hex}`)) });
        i = j;
        continue;
      }
      while (j < expr.length && /[0-9_]/u.test(expr[j])) j += 1;
      const digits = expr.slice(i, j).replace(/_/gu, "");
      if (expr[j] === "L") j += 1;
      tokens.push({ type: "num", value: digits });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/u.test(ch)) {
      let j = i;
      while (j < expr.length && /[a-zA-Z0-9_]/u.test(expr[j])) j += 1;
      const ident = expr.slice(i, j);
      tokens.push({ type: "ident", value: ident });
      i = j;
      continue;
    }
    return null;
  }
  return tokens;
}

/**
 * Run a single batched Z3 satisfiability check for every `proof_require` conjunction
 * across `packages/core-mbt/mbt` to detect vacuous preconditions (`unsat`).
 */
export function checkPreconditionVacuity(parsedPkg, { env = buildProverEnv() } = {}) {
  const constrained = parsedPkg.functions.filter((fn) => fn.requires.length > 0);
  const queries = [];
  const skipped = [];

  for (const fn of constrained) {
    const varDecls = new Map();
    for (const p of fn.params) {
      if (p.type === "Bool") varDecls.set(p.name, { sort: "Bool", mbtType: p.type, nonNegative: false });
      else if (p.type === "Int" || p.type === "Int64") {
        varDecls.set(p.name, { sort: "Int", mbtType: p.type, nonNegative: false });
      } else if (parsedPkg.structs.has(p.type)) {
        varDecls.set(p.name, { sort: "Struct", mbtType: p.type, nonNegative: false });
      } else if (p.type.startsWith("FixedArray[")) {
        varDecls.set(p.name, { sort: "Array", mbtType: p.type, nonNegative: false });
      }
    }

    const assertions = [];
    let ok = true;
    for (const req of fn.requires) {
      const smt = moonBitExprToSmt(req, varDecls, parsedPkg.structs, parsedPkg.constants || new Map());
      if (!smt) {
        ok = false;
        break;
      }
      assertions.push(smt);
    }

    if (!ok) {
      skipped.push(`${fn.file}:${fn.name}`);
      continue;
    }

    const lines = ["(push)"];
    for (const [vName, meta] of varDecls.entries()) {
      if (meta.sort === "Int" || meta.sort === "Bool") {
        lines.push(`(declare-const ${vName} ${meta.sort})`);
        if (meta.sort === "Int") {
          if (meta.nonNegative) {
            lines.push(`(assert (and (>= ${vName} 0) (<= ${vName} 2147483647)))`);
          } else if (meta.mbtType === "Int64") {
            lines.push(`(assert (and (>= ${vName} (- 9223372036854775808)) (<= ${vName} 9223372036854775807)))`);
          } else {
            lines.push(`(assert (and (>= ${vName} (- 2147483648)) (<= ${vName} 2147483647)))`);
          }
        }
      }
    }
    for (const a of assertions) lines.push(`(assert ${a})`);
    lines.push("(check-sat)");
    lines.push("(pop)");
    queries.push({ id: `${fn.file}:${fn.name}`, smt: lines.join("\n") });
  }

  if (queries.length === 0) {
    return {
      z3Available: true,
      constrainedFunctions: constrained.length,
      checkedFunctions: 0,
      satFunctions: 0,
      vacuousFunctions: [],
      unknownFunctions: [],
      skippedFunctions: skipped,
    };
  }

  const script = queries.map((q) => q.smt).join("\n") + "\n";
  let stdout = "";
  try {
    stdout = execFileSync("z3", ["-in"], {
      input: script,
      encoding: "utf8",
      env,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return {
        z3Available: false,
        constrainedFunctions: constrained.length,
        checkedFunctions: 0,
        satFunctions: 0,
        vacuousFunctions: [],
        unknownFunctions: [],
        skippedFunctions: skipped,
      };
    }
    throw err;
  }

  const results = stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line === "sat" || line === "unsat" || line === "unknown");

  const vacuousFunctions = [];
  const unknownFunctions = [];
  let satFunctions = 0;
  for (let i = 0; i < queries.length; i += 1) {
    const verdict = results[i] || "unknown";
    if (verdict === "sat") satFunctions += 1;
    else if (verdict === "unsat") vacuousFunctions.push(queries[i].id);
    else unknownFunctions.push(queries[i].id);
  }

  return {
    z3Available: true,
    constrainedFunctions: constrained.length,
    checkedFunctions: queries.length,
    satFunctions,
    vacuousFunctions,
    unknownFunctions,
    skippedFunctions: skipped,
  };
}

/**
 * Analyze contract completeness (COI): tautology postconditions, struct field constraints,
 * parameter participation, and witness test presence.
 */
export function analyzeContractCompleteness(parsedPkg, testSource) {
  const cleanTestSource = stripComments(testSource);
  let totalStructFields = 0;
  let constrainedStructFields = 0;
  let totalParams = 0;
  let paramsInContracts = 0;
  let totalPublicFunctions = 0;
  let publicWithWitness = 0;
  let functionalProvedFunctions = 0;

  const tautologyEnsures = [];
  const unconstrainedStructFields = [];
  const publicMissingWitness = [];

  for (const fn of parsedPkg.functions) {
    if (fn.isPublic) {
      totalPublicFunctions += 1;
      if (new RegExp(`\\b${fn.name}\\s*\\(`, "u").test(cleanTestSource)) {
        publicWithWitness += 1;
      } else {
        publicMissingWitness.push(`${fn.file}:${fn.name}`);
      }
    }

    let fnHasTautology = false;
    for (const ensureExpr of fn.ensures) {
      if (isTautologyEnsureExpr(ensureExpr)) {
        fnHasTautology = true;
        tautologyEnsures.push(`${fn.file}:${fn.name} (${ensureExpr.trim()})`);
      }
    }

    const contractText = [...fn.requires, ...fn.ensures].join("\n");

    for (const p of fn.params) {
      totalParams += 1;
      if (new RegExp(`\\b${p.name}\\b`, "u").test(contractText)) {
        paramsInContracts += 1;
      }
    }

    let fnHasUnconstrainedField = false;
    if (parsedPkg.structs.has(fn.returnType)) {
      const fields = parsedPkg.structs.get(fn.returnType);
      const boundFields = new Set();
      for (const ensureExpr of fn.ensures) {
        const arrow = ensureExpr.match(/^([a-zA-Z0-9_]+)\s*=>\s*([\s\S]+)$/u);
        if (!arrow) continue;
        const param = arrow[1];
        const pred = arrow[2];
        for (const f of fields) {
          if (new RegExp(`\\b${param}\\.${f.name}\\b`, "u").test(pred)) {
            boundFields.add(f.name);
          }
        }
      }
      const missing = [];
      for (const f of fields) {
        totalStructFields += 1;
        if (boundFields.has(f.name)) {
          constrainedStructFields += 1;
        } else {
          missing.push(f.name);
        }
      }
      if (missing.length > 0) {
        fnHasUnconstrainedField = true;
        unconstrainedStructFields.push(`${fn.file}:${fn.name} -> ${fn.returnType} [${missing.join(", ")}]`);
      }
    }

    if (fn.ensures.length > 0 && !fnHasTautology && !fnHasUnconstrainedField) {
      functionalProvedFunctions += 1;
    }
  }

  const totalFunctions = parsedPkg.functions.length;
  const provedFunctions = parsedPkg.functions.filter((f) => f.hasWhere).length;

  return {
    modules: parsedPkg.files.length,
    totalFunctions,
    provedFunctions,
    functionalProvedFunctions,
    functionalContractPct: totalFunctions ? roundPct(functionalProvedFunctions / totalFunctions) : 100,
    proofRequireCount: parsedPkg.functions.reduce((acc, f) => acc + f.requires.length, 0),
    proofEnsureCount: parsedPkg.functions.reduce((acc, f) => acc + f.ensures.length, 0),
    proofInvariantCount: parsedPkg.functions.reduce((acc, f) => acc + f.bodyInvariants, 0),
    proofYieldCount: parsedPkg.functions.reduce((acc, f) => acc + f.bodyYields, 0),
    tautologyEnsures,
    totalStructFields,
    constrainedStructFields,
    structFieldConstraintPct: totalStructFields ? roundPct(constrainedStructFields / totalStructFields) : 100,
    unconstrainedStructFields,
    totalParams,
    paramsInContracts,
    paramCoiPct: totalParams ? roundPct(paramsInContracts / totalParams) : 100,
    totalPublicFunctions,
    publicWithWitness,
    publicWitnessPct: totalPublicFunctions ? roundPct(publicWithWitness / totalPublicFunctions) : 100,
    publicMissingWitness,
  };
}

/**
 * Analyze production wiring of all `#export_name` symbols in `packages/core-mbt/mbt`.
 */
function analyzeProductionWiring(repoRoot, parsedPkg) {
  const bridgeDir = path.join(repoRoot, "packages/core-mbt/src");
  const bridgeFiles = walkFiles(bridgeDir, (name) => name.endsWith(".ts") && !name.endsWith(".d.ts"), SKIP_DIRS);
  const indexSrc = bridgeFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  const allMbtClean = [...parsedPkg.fileSources.values()]
    .map((src) => stripComments(src).replace(/#export_name\("[^"]+"\)/gu, ""))
    .join("\n");

  const wiredInIndex = [];
  const internalHelpers = [];
  const theoremLemmas = [];
  const orphanExports = [];

  for (const fn of parsedPkg.functions) {
    if (!fn.exportName) continue;
    const inIndex = new RegExp(`\\b${fn.exportName}\\b`, "u").test(indexSrc);
    if (inIndex) {
      wiredInIndex.push(`${fn.file}:${fn.exportName}`);
      continue;
    }
    if (fn.isTheoremLemma) {
      theoremLemmas.push(`${fn.file}:${fn.exportName}`);
      continue;
    }
    const occurrences = (allMbtClean.match(new RegExp(`\\b${fn.name}\\b`, "gu")) || []).length;
    if (occurrences > 1) {
      internalHelpers.push(`${fn.file}:${fn.exportName}`);
    } else {
      orphanExports.push(`${fn.file}:${fn.exportName}`);
    }
  }

  // Also check TS exports across packages/core-mbt/src/*.ts referenced by prod TS/TSX
  const tsExports = [...new Set(
    [...indexSrc.matchAll(/export\s+(?:function|const)\s+([a-zA-Z0-9_]+)/gu)].map((m) => m[1]),
  )];
  const prodTsFiles = ["packages", "apps"].flatMap((root) =>
    walkFiles(
      path.join(repoRoot, root),
      (name, full) =>
        isProductionSourceCandidate(name, full, /\.(?:ts|tsx|mjs|cjs|js)$/u) &&
        !full.includes("/packages/core-mbt/"),
      SKIP_DIRS,
    ),
  );

  const usedTsExports = new Set();
  let prodFilesImportingCoreMbt = 0;
  for (const full of prodTsFiles) {
    const src = fs.readFileSync(full, "utf8");
    if (!src.includes("@xmatrix/core-mbt")) continue;
    prodFilesImportingCoreMbt += 1;
    for (const exp of tsExports) {
      if (new RegExp(`\\b${exp}\\b`, "u").test(src)) usedTsExports.add(exp);
    }
  }

  const unusedTsExports = tsExports.filter((exp) => !usedTsExports.has(exp));
  const nonTheoremExports = wiredInIndex.length + internalHelpers.length + orphanExports.length;
  const activeExportPct = nonTheoremExports
    ? roundPct((wiredInIndex.length + internalHelpers.length) / nonTheoremExports)
    : 100;

  return {
    totalMbtExports: wiredInIndex.length + internalHelpers.length + theoremLemmas.length + orphanExports.length,
    wiredInIndexCount: wiredInIndex.length,
    internalHelperCount: internalHelpers.length,
    theoremLemmaCount: theoremLemmas.length,
    orphanExports,
    activeExportPct,
    tsExportCount: tsExports.length,
    tsUsedInProdCount: usedTsExports.size,
    unusedTsExports,
    prodFilesImportingCoreMbt,
    totalProdTsFiles: prodTsFiles.length,
  };
}

/**
 * Run `moon test --enable-coverage` + `moon coverage report -f summary` to collect
 * concrete witness branch coverage across `packages/core-mbt/mbt`.
 */
function collectMoonWitnessCoverage(repoRoot, { env = buildProverEnv() } = {}) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  execFileSync("moon", ["coverage", "clean"], {
    cwd: mbtDir,
    env,
    stdio: "pipe",
  });
  execFileSync("moon", ["test", "--enable-coverage"], {
    cwd: mbtDir,
    env,
    stdio: "pipe",
  });
  const summary = execFileSync("moon", ["coverage", "report", "-f", "summary"], {
    cwd: mbtDir,
    env,
    encoding: "utf8",
  });
  return parseMoonCoverageSummary(summary);
}

export function parseMoonCoverageSummary(rawText) {
  const byFile = {};
  let covered = 0;
  let total = 0;
  for (const line of rawText.split("\n")) {
    const totalMatch = line.match(/^Total:\s*(\d+)\s*\/\s*(\d+)/u);
    if (totalMatch) {
      covered = Number(totalMatch[1]);
      total = Number(totalMatch[2]);
      continue;
    }
    const fileMatch = line.match(/^([a-zA-Z0-9_./-]+\.mbt):\s*(\d+)\s*\/\s*(\d+)/u);
    if (fileMatch) {
      const c = Number(fileMatch[2]);
      const t = Number(fileMatch[3]);
      byFile[fileMatch[1]] = { covered: c, total: t, pct: t ? roundPct(c / t) : 100 };
    }
  }
  const zeroModules = Object.entries(byFile)
    .filter(([, v]) => v.total > 0 && v.covered === 0)
    .map(([k]) => k)
    .sort();
  return {
    coveredBranches: covered,
    totalBranches: total,
    branchCoveragePct: total > 0 ? roundPct(covered / total) : 0,
    zeroCoverageModules: zeroModules,
    byFile,
  };
}

function checkGeneratedArtifactsInSync(repoRoot, env) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const generatedDir = path.join(repoRoot, "packages/core-mbt/generated");
  const buildOutDir = path.join(mbtDir, "_build/js/release/build");
  execFileSync("moon", ["build", "--target", "js", "--release"], {
    cwd: mbtDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const drifted = [];
  for (const name of ["core.js", "core.d.ts", "moonbit.d.ts"]) {
    const srcPath = path.join(buildOutDir, name);
    const dstPath = path.join(generatedDir, name);
    let expected = fs.readFileSync(srcPath, "utf8").replace(/\r\n/gu, "\n");
    if (name === "core.js" || name === "core.d.ts") {
      expected = `// Generated from packages/core-mbt/mbt via \`node scripts/verify-moonbit.mjs --write\`. Do not edit by hand.\n${expected}`;
    }
    const existing = fs.existsSync(dstPath)
      ? fs.readFileSync(dstPath, "utf8").replace(/\r\n/gu, "\n")
      : null;
    if (existing !== expected) drifted.push(`packages/core-mbt/generated/${name}`);
  }
  return drifted;
}

function runMoonProveCheck(repoRoot, { env = buildProverEnv() } = {}) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const startedAt = Date.now();
  try {
    const stdout = execFileSync("moon", ["prove", "--deny-warn"], {
      cwd: mbtDir,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const match = stdout.match(/(\d+)\s+goals?\s+proved/u);
    const driftedArtifacts = checkGeneratedArtifactsInSync(repoRoot, env);
    return {
      executed: true,
      passed: true,
      artifactsInSync: driftedArtifacts.length === 0,
      driftedArtifacts,
      goalsProved: match ? Number(match[1]) : 0,
      durationMs: Date.now() - startedAt,
      error: null,
    };
  } catch (err) {
    return {
      executed: true,
      passed: false,
      artifactsInSync: false,
      driftedArtifacts: [],
      goalsProved: 0,
      durationMs: Date.now() - startedAt,
      error: err?.stderr?.toString?.() || err?.message || "moon prove failed",
    };
  }
}

/**
 * Classify production source files across `packages/` and `apps/` to compute
 * Formal Verification Codebase Share and rank the top unformalized pure-logic candidates.
 *
 * Strictly ONLY Z3-verified `.mbt` modules (`packages/core-mbt/mbt`) count as `formal: true`.
 * The TypeScript bridge (`packages/core-mbt/src`) is measured under Unit Test V8 coverage.
 */
function analyzeCodebaseFormalShare(repoRoot) {
  const packages = [
    { name: "@xmatrix/core-mbt", dir: "packages/core-mbt/mbt", extRe: /\.mbt$/u, formal: true },
    { name: "@xmatrix/core-mbt (bridge)", dir: "packages/core-mbt/src", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/protocol", dir: "packages/protocol/src", mbtDir: "packages/protocol/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/hub", dir: "packages/hub/src", mbtDir: "packages/hub/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/db", dir: "packages/db/src", mbtDir: "packages/db/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/billing", dir: "packages/billing/src", mbtDir: "packages/billing/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/billing-official", dir: "packages/billing-official/src", mbtDir: "packages/billing-official/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/decision-model", dir: "packages/decision-model/src", mbtDir: "packages/decision-model/mbt", extRe: /\.(?:ts|tsx|mjs)$/u, formal: false },
    { name: "@xmatrix/web", dir: "apps/web/src", mbtDir: "apps/web/mbt", extRe: /\.(?:ts|tsx)$/u, formal: false },
    { name: "@xmatrix/desktop", dir: "apps/desktop/src", mbtDir: "apps/desktop/mbt", extRe: /\.(?:ts|tsx|cjs|mjs)$/u, formal: false },
    { name: "@xmatrix/chrome-extension", dir: "apps/chrome-extension", mbtDir: "apps/chrome-extension/mbt", extRe: /\.(?:ts|tsx|js|mjs)$/u, formal: false },
  ];

  let formalSloc = 0;
  let applicationMbtSloc = 0;
  let pureCandidateSloc = 0;
  let shellSloc = 0;
  const byPackage = {};
  const pureCandidates = [];

  for (const pkg of packages) {
    const absDir = path.join(repoRoot, pkg.dir);
    const files = fs.existsSync(absDir)
      ? walkFiles(
          absDir,
          (name, full) =>
            name !== "core_test.mbt" &&
            !isVendoredThirdPartyPath(full) &&
            isProductionSourceCandidate(name, full, pkg.extRe),
          SKIP_DIRS,
        )
      : [];
    const mbtFiles =
      pkg.mbtDir && fs.existsSync(path.join(repoRoot, pkg.mbtDir))
        ? walkFiles(
            path.join(repoRoot, pkg.mbtDir),
            (name, full) =>
              name.endsWith(".mbt") &&
              !name.endsWith("_test.mbt") &&
              !name.endsWith("_wbtest.mbt") &&
              name !== "core_test.mbt" &&
              !isVendoredThirdPartyPath(full),
            SKIP_DIRS,
          )
        : [];
    if (files.length === 0 && mbtFiles.length === 0) continue;

    let pkgFormal = 0;
    let pkgAppMbt = 0;
    let pkgPure = 0;
    let pkgShell = 0;
    for (const full of files) {
      const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
      const src = fs.readFileSync(full, "utf8");
      const sloc = countExecutableSloc(src);
      if (sloc === 0) continue;
      if (pkg.formal) {
        pkgFormal += sloc;
      } else {
        const isStaticData =
          /\/(?:i18n|locales|translations)\//u.test(rel) ||
          rel.endsWith(".catalog.ts") ||
          /\/docs\/guide\//u.test(rel);
        const isUiOrIo =
          isStaticData ||
          full.endsWith(".tsx") ||
          IO_OR_UI_IMPORT_RE.test(src) ||
          IO_OR_UI_RUNTIME_RE.test(src);
        if (isUiOrIo) {
          pkgShell += sloc;
        } else {
          pkgPure += sloc;
          pureCandidates.push({ file: rel, pkg: pkg.name, sloc });
        }
      }
    }
    for (const full of mbtFiles) {
      const sloc = countExecutableSloc(fs.readFileSync(full, "utf8"));
      pkgAppMbt += sloc;
    }

    formalSloc += pkgFormal;
    applicationMbtSloc += pkgAppMbt;
    pureCandidateSloc += pkgPure;
    shellSloc += pkgShell;
    byPackage[pkg.name] = {
      files: files.length + mbtFiles.length,
      formalSloc: pkgFormal,
      applicationMbtSloc: pkgAppMbt,
      pureCandidateSloc: pkgPure,
      shellSloc: pkgShell,
      totalSloc: pkgFormal + pkgAppMbt + pkgPure + pkgShell,
    };
  }

  const moonbitTotalSloc = formalSloc + applicationMbtSloc;
  const totalSloc = moonbitTotalSloc + pureCandidateSloc + shellSloc;
  const formalizableSloc = moonbitTotalSloc + pureCandidateSloc;
  pureCandidates.sort((a, b) => b.sloc - a.sloc);

  return {
    formalSloc,
    applicationMbtSloc,
    moonbitTotalSloc,
    pureCandidateSloc,
    shellSloc,
    totalSloc,
    formalWholeRepoPct: totalSloc ? roundPct(formalSloc / totalSloc) : 0,
    formalOfPureLogicPct: formalizableSloc ? roundPct(formalSloc / formalizableSloc) : 0,
    moonbitWholeRepoPct: totalSloc ? roundPct(moonbitTotalSloc / totalSloc) : 0,
    moonbitOfPureLogicPct: formalizableSloc ? roundPct(moonbitTotalSloc / formalizableSloc) : 0,
    byPackage,
    topPureCandidates: pureCandidates.slice(0, 15),
  };
}

export function roundPct(ratio) {
  return Math.round(ratio * 1000) / 10;
}

export function collectFormalCoverageReport(repoRoot, { withWitness = false, withProve = false } = {}) {
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  const testSrc = fs.readFileSync(path.join(mbtDir, "core_test.mbt"), "utf8");
  const parsedPkg = parseMoonBitPackage(mbtDir);
  const contracts = analyzeContractCompleteness(parsedPkg, testSrc);
  const vacuity = checkPreconditionVacuity(parsedPkg);
  const wiring = analyzeProductionWiring(repoRoot, parsedPkg);
  const codebase = analyzeCodebaseFormalShare(repoRoot);
  const hygieneViolations = [];
  const structFieldsMap = new Map(
    [...parsedPkg.structs.entries()].map(([k, fields]) => [k, fields.map((f) => f.name)]),
  );
  for (const [fileName, src] of parsedPkg.fileSources.entries()) {
    hygieneViolations.push(...scanMoonBitFormalHygiene(src, `packages/core-mbt/mbt/${fileName}`, structFieldsMap));
  }
  const witness = withWitness ? collectMoonWitnessCoverage(repoRoot) : null;
  const prove = withProve ? runMoonProveCheck(repoRoot) : null;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    contracts,
    vacuity,
    wiring,
    witness,
    prove,
    codebase,
    hygieneViolations,
  };
}

export function evaluateFormalRatchet(report, ratchet, { requireZ3 = false, requireProve = false } = {}) {
  const failures = [];
  const f = ratchet?.formal;
  if (!f) return failures;

  if (report.hygieneViolations.length > 0) {
    failures.push(`formal hygiene violations: ${report.hygieneViolations.length} (expected 0)`);
  }
  if (report.contracts.tautologyEnsures.length > f.maxTautologyEnsures) {
    failures.push(
      `tautology postconditions: ${report.contracts.tautologyEnsures.length} > max ${f.maxTautologyEnsures}`,
    );
  }
  if (report.contracts.structFieldConstraintPct < f.minStructFieldConstraintPct) {
    failures.push(
      `struct field COI coverage: ${report.contracts.structFieldConstraintPct}% < min ${f.minStructFieldConstraintPct}%`,
    );
  }
  if (report.contracts.functionalContractPct < f.minFunctionalContractPct) {
    failures.push(
      `functional contract rate: ${report.contracts.functionalContractPct}% < min ${f.minFunctionalContractPct}%`,
    );
  }
  if (report.contracts.publicWitnessPct < f.minPublicWitnessPct) {
    failures.push(
      `public function witness coverage: ${report.contracts.publicWitnessPct}% < min ${f.minPublicWitnessPct}%`,
    );
  }
  if (report.vacuity.skippedFunctions.length > 0) {
    failures.push(
      `untranslated preconditions skipped by Z3 vacuity check: ${report.vacuity.skippedFunctions.join(", ")}`,
    );
  }
  if (requireZ3 && !report.vacuity.z3Available) {
    failures.push("Z3 solver unavailable for precondition non-vacuity check (fail closed)");
  }
  if (report.vacuity.z3Available) {
    if (report.vacuity.vacuousFunctions.length > 0) {
      failures.push(
        `vacuous preconditions (Z3 UNSAT): ${report.vacuity.vacuousFunctions.join(", ")}`,
      );
    }
    if (report.vacuity.unknownFunctions.length > 0) {
      failures.push(
        `indeterminate preconditions (Z3 unknown): ${report.vacuity.unknownFunctions.join(", ")}`,
      );
    }
    if (report.vacuity.satFunctions !== report.vacuity.constrainedFunctions) {
      failures.push(
        `precondition SAT count mismatch: ${report.vacuity.satFunctions}/${report.vacuity.constrainedFunctions} SAT`,
      );
    }
  }
  if (requireProve && (!report.prove?.passed || !report.prove?.artifactsInSync)) {
    failures.push(
      `moon prove / generated artifact check failed: ${report.prove?.error || (report.prove?.driftedArtifacts?.length ? `drifted [${report.prove.driftedArtifacts.join(", ")}]` : "not executed")}`,
    );
  }
  if (report.wiring.orphanExports.length > f.maxOrphanExports) {
    failures.push(
      `orphan #export_name proofs: ${report.wiring.orphanExports.length} > max ${f.maxOrphanExports}`,
    );
  }
  if (report.witness) {
    if (report.witness.totalBranches <= 0) {
      failures.push("MoonBit witness coverage report is empty (0 total branches; fail closed)");
    } else if (report.witness.branchCoveragePct < f.minWitnessBranchCoveragePct) {
      failures.push(
        `MoonBit witness branch coverage: ${report.witness.branchCoveragePct}% < min ${f.minWitnessBranchCoveragePct}%`,
      );
    }
  }
  return failures;
}

function formatHumanReport(report) {
  const c = report.contracts;
  const v = report.vacuity;
  const w = report.wiring;
  const cb = report.codebase;
  const lines = [
    "=== xMatrix Formal Verification Coverage (FVC) ===",
    `Modules: ${c.modules} | Functions: ${c.provedFunctions}/${c.totalFunctions} proved | Functional contracts: ${c.functionalProvedFunctions}/${c.totalFunctions} (${c.functionalContractPct}%)`,
    `Contracts: ${c.proofRequireCount} requires, ${c.proofEnsureCount} ensures, ${c.proofInvariantCount} invariants, ${c.proofYieldCount} yields`,
    `COI Struct Fields: ${c.constrainedStructFields}/${c.totalStructFields} (${c.structFieldConstraintPct}%) | Param COI: ${c.paramsInContracts}/${c.totalParams} (${c.paramCoiPct}%)`,
    `Tautology Ensures: ${c.tautologyEnsures.length} | Hygiene Violations: ${report.hygieneViolations.length}`,
    `Precondition Vacuity (Z3): ${v.z3Available ? `${v.satFunctions}/${v.checkedFunctions} SAT, ${v.vacuousFunctions.length} UNSAT (${v.skippedFunctions.length} complex skipped)` : "z3 not installed"}`,
    `Production Wiring: ${w.wiredInIndexCount} wired + ${w.internalHelperCount} helpers + ${w.theoremLemmaCount} theorems | ${w.orphanExports.length} orphan exports (${w.activeExportPct}% active) | ${w.prodFilesImportingCoreMbt}/${w.totalProdTsFiles} prod files consume @xmatrix/core-mbt`,
    `Public Function Witnesses (core_test.mbt): ${c.publicWithWitness}/${c.totalPublicFunctions} (${c.publicWitnessPct}%)`,
  ];
  if (report.witness) {
    lines.push(
      `MoonBit Witness Branch Coverage: ${report.witness.coveredBranches}/${report.witness.totalBranches} (${report.witness.branchCoveragePct}%) | 0%-modules: ${report.witness.zeroCoverageModules.length}`,
    );
  }
  lines.push(
    `Codebase Formal Share: ${cb.formalSloc} formal SLOC / ${cb.totalSloc} total SLOC (${cb.formalWholeRepoPct}% whole-repo, ${cb.formalOfPureLogicPct}% of pure-logic domain [${cb.formalSloc}/${cb.formalSloc + cb.pureCandidateSloc}])`,
  );
  return lines.join("\n");
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const args = new Set(process.argv.slice(2));
  const jsonOut = args.has("--json");
  const withWitness = args.has("--with-witness");
  const withProve = args.has("--with-prove");
  const checkRatchet = args.has("--check-ratchet");

  const report = collectFormalCoverageReport(repoRoot, { withWitness, withProve });
  if (jsonOut) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    console.log(formatHumanReport(report));
  }

  if (checkRatchet) {
    const ratchetPath = path.join(repoRoot, "scripts", "coverage-ratchet.json");
    if (!fs.existsSync(ratchetPath)) {
      console.error(`Missing coverage ratchet baseline: ${ratchetPath}`);
      process.exit(1);
    }
    const ratchet = JSON.parse(fs.readFileSync(ratchetPath, "utf8"));
    const failures = evaluateFormalRatchet(report, ratchet, {
      requireZ3: withWitness || withProve || Boolean(process.env.CI),
      requireProve: withProve,
    });
    if (failures.length > 0) {
      console.error("\nFormal verification coverage ratchet failed:");
      for (const failure of failures) console.error(`  - ${failure}`);
      process.exit(1);
    }
    if (!jsonOut) console.log("OK: Formal verification coverage meets all ratchet thresholds.");
  }
}

if (isCliMain(import.meta.url)) {
  main();
}
