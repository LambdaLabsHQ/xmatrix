#!/usr/bin/env node
/**
 * Formal Verification Hygiene Gate (`pnpm run check:formal-hygiene`).
 *
 * Enforces `docs/architecture/formal-verification-practice.md` so MoonBit + Z3
 * proofs stay focused on non-trivial authoritative pure cores instead of
 * "verification theater":
 *
 *   1. No unreachable-constant tautology proofs in `packages/core-mbt/mbt/*.mbt`:
 *      `proof_ensure: result => result != K` fails when literal `K` never appears
 *      anywhere in the function body.
 *   2. No constant-literal oracle calls in production TS/TSX (`packages/`, `apps/`):
 *      calling an `@xmatrix/core-mbt` export with only compile-time constant
 *      arguments (or a single object literal whose values are all constants) is a
 *      disguised `if (true)` / `if (false)` and is forbidden.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { stripComments, walkFiles } from "./check-declarative-control-invariants.mjs";

const SKIP_DIRS = new Set(["node_modules", "dist", "generated", "_build", ".next"]);

/**
 * Scan one MoonBit `.mbt` source file for unreachable-constant tautology proofs.
 * Returns human-readable violation strings.
 */
export function scanMoonBitFormalHygiene(source, relPath = "module.mbt") {
  const violations = [];
  const fnRe = /\bpub\s+fn\s+([a-zA-Z0-9_]+)\s*\([\s\S]*?\)\s*->\s*[^\n{]+\s*where\s*\{/gu;
  let match;
  while ((match = fnRe.exec(source)) !== null) {
    const fnName = match[1];
    const whereStart = match.index + match[0].length;
    const whereEnd = findMatchingDelimiter(source, whereStart - 1, "{", "}", "\"");
    if (whereEnd === -1) continue;
    const bodyOpen = source.indexOf("{", whereEnd + 1);
    if (bodyOpen === -1) continue;
    const bodyEnd = findMatchingDelimiter(source, bodyOpen, "{", "}", "\"");
    if (bodyEnd === -1) continue;

    const whereClause = stripComments(source.slice(whereStart, whereEnd));
    const body = stripComments(source.slice(bodyOpen + 1, bodyEnd));

    for (const ensureMatch of whereClause.matchAll(/proof_ensure\s*:\s*([a-zA-Z0-9_]+)\s*=>\s*([^,\n]+)/gu)) {
      const param = ensureMatch[1];
      const expr = ensureMatch[2];
      // Check `param != K` where K is a non-negative integer literal never present in body.
      const neqRe = new RegExp(`\\b${param}\\s*!=\\s*(\\d+)\\b`, "gu");
      for (const neq of expr.matchAll(neqRe)) {
        const literal = neq[1];
        if (!new RegExp(`(?<![a-zA-Z0-9_.])${literal}(?![a-zA-Z0-9_.])`, "u").test(body)) {
          violations.push(
            `${relPath}:${fnName}: unreachable-constant tautology proof \`${param} != ${literal}\` — literal ${literal} never appears in function body (remove fake oracle or enforce at owning boundary).`,
          );
        }
      }
    }
  }
  return violations;
}

function findMatchingDelimiter(text, openIdx, openChar, closeChar, quotes) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = openIdx; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (quotes.includes(ch)) quote = ch;
    else if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevelCommas(text) {
  const parts = [];
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "\"" || ch === "'" || ch === "`") quote = ch;
    else if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    else if (ch === "{") brace += 1;
    else if (ch === "}") brace -= 1;
    else if (ch === "[") bracket += 1;
    else if (ch === "]") bracket -= 1;
    else if (ch === "," && paren === 0 && brace === 0 && bracket === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function isConstantExpression(raw) {
  const s = raw.trim();
  if (!s) return false;
  if (/^(?:true|false|null|undefined|-?\d+(?:\.\d+)?)$/u.test(s)) return true;
  if (/^"(?:[^"\\]|\\.)*"$/u.test(s) || /^'(?:[^'\\]|\\.)*'$/u.test(s)) return true;
  if (/^`(?:[^`\\$]|\\.)*`$/u.test(s)) return true;
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return true;
    const entries = splitTopLevelCommas(inner);
    return entries.every((entry) => {
      const colonIdx = entry.indexOf(":");
      if (colonIdx === -1) return false; // shorthand identifier => variable, not constant
      const val = entry.slice(colonIdx + 1).trim();
      return isConstantExpression(val);
    });
  }
  return false;
}

/**
 * Scan one production TS/TSX source file for constant-literal invocations of
 * functions imported from `@xmatrix/core-mbt`.
 */
export function scanTsConstantOracleCalls(source, relPath = "file.ts") {
  const code = stripComments(source);
  const importedNames = new Set();
  for (const m of code.matchAll(/import\s*\{([^{}]*)\}\s*from\s*["']@xmatrix\/core-mbt["']/gu)) {
    for (const part of m[1].split(",")) {
      const cleaned = part.replace(/^\s*type\s+/u, "").trim();
      if (!cleaned) continue;
      if (part.trim().startsWith("type ")) continue;
      const asMatch = cleaned.match(/\bas\s+([a-zA-Z0-9_$]+)/u);
      const localName = asMatch ? asMatch[1] : cleaned;
      if (/^[a-zA-Z0-9_$]+$/u.test(localName)) importedNames.add(localName);
    }
  }
  if (importedNames.size === 0) return [];

  const violations = [];
  for (const name of importedNames) {
    const callRe = new RegExp(`(?<![a-zA-Z0-9_$.])${name}\\s*\\(`, "gu");
    let match;
    while ((match = callRe.exec(code)) !== null) {
      // Skip function/import declarations.
      const prefix = code.slice(Math.max(0, match.index - 24), match.index);
      if (/\b(?:function|export|const|let|var)\s*$/u.test(prefix)) continue;
      const openIdx = match.index + match[0].length - 1;
      const closeIdx = findMatchingDelimiter(code, openIdx, "(", ")", "\"'`");
      if (closeIdx === -1) continue;
      const argsRaw = code.slice(openIdx + 1, closeIdx).trim();
      if (!argsRaw) continue;
      const args = splitTopLevelCommas(argsRaw);
      const isMultiOrObjectCall = args.length >= 2 || (args.length === 1 && args[0].startsWith("{"));
      if (isMultiOrObjectCall && args.every(isConstantExpression)) {
        const line = code.slice(0, match.index).split("\n").length;
        violations.push(
          `${relPath}:${line}: constant-literal oracle call \`${name}(${argsRaw.replace(/\s+/gu, " ").slice(0, 80)})\` — calling a @xmatrix/core-mbt proof with only constant literals is verification theater.`,
        );
      }
    }
  }
  return violations;
}

export function scanRepoFormalVerificationHygiene(repoRoot) {
  const violations = [];
  const mbtDir = path.join(repoRoot, "packages/core-mbt/mbt");
  for (const full of walkFiles(mbtDir, (name) => name.endsWith(".mbt") && name !== "core_test.mbt", SKIP_DIRS).sort()) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    violations.push(...scanMoonBitFormalHygiene(fs.readFileSync(full, "utf8"), rel));
  }

  for (const root of ["packages", "apps"]) {
    const dir = path.join(repoRoot, root);
    const tsFiles = walkFiles(
      dir,
      (name, full) =>
        /\.(?:ts|tsx)$/u.test(name) &&
        !/\.(?:test|spec|d)\./u.test(name) &&
        !full.includes("/test/") &&
        !full.includes("/tests/") &&
        !full.includes("/e2e/"),
      SKIP_DIRS,
    );
    for (const full of tsFiles.sort()) {
      const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
      violations.push(...scanTsConstantOracleCalls(fs.readFileSync(full, "utf8"), rel));
    }
  }
  return violations;
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const violations = scanRepoFormalVerificationHygiene(repoRoot);
  if (violations.length > 0) {
    console.error(`Formal verification hygiene check failed (${violations.length} violation(s)):`);
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log("OK: Formal verification hygiene passed (0 tautology proofs, 0 constant-literal oracle calls).");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
