#!/usr/bin/env node
/**
 * A ratchet on the shapes of code that let state outlive, or leak out of, the scope it belongs to (an account, a
 * Space, a conversation, one visit to it). Each was the cause of a bug found on 2026-11-30: a quote replayed into
 * another conversation, a draft hidden after its composer came back, a face cache read by the next account.
 *
 * The shapes are counted per file against `apps/web/lifecycle-budget.json`. A file may never hold more than its
 * budget, and a file not listed holds none: new code cannot add one. When a file drops below its budget the check
 * fails until the budget is lowered (`--write`), so the count only goes down.
 *
 * - eventAsState: a one-shot action kept as React state and matched by a "handled" ref. The state outlives the
 *   component that remembers handling it, so a remount replays it. Call a function, or tell a live handler.
 * - moduleState: a module-level `let`, or an empty Map/Set made at module level. It belongs to the process, so it
 *   survives the account, Space or conversation it was filled for. Hold it in the scope that owns it.
 * - rawStorage: `localStorage`/`sessionStorage` used directly. A key without its owner is read by whoever signs
 *   in next. Go through a helper that takes the owner (lib/user-space-local-state.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SHAPES = {
  eventAsState: [
    /\bconst\s+\[\s*\w*(?:Request|RequestId|Nonce|Signal)\s*,\s*set\w+\s*\]\s*=\s*useState\b/gu,
    /\bconst\s+(?:handled|consumed|lastHandled)\w*Ref\s*=\s*useRef\b/gu,
  ],
  moduleState: [
    /^(?:export\s+)?let\s+\w+/gmu,
    /^(?:export\s+)?const\s+\w+(?:\s*:\s*[^=\n]+)?\s*=\s*new\s+(?:Map|Set)\s*(?:<[^\n]*>)?\(\s*\)/gmu,
  ],
  rawStorage: [/\b(?:localStorage|sessionStorage)\s*\.\s*(?:getItem|setItem|removeItem|clear|key)\b/gu],
};

/** A file's text with comments and string contents blanked, line breaks kept, so a shape named in prose is not counted. */
function codeOnly(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/gu,
    (found) => found.replace(/[^\n]/gu, " "));
}

/** How many of each shape a source file holds. */
export function lifecycleShapes(text) {
  const code = codeOnly(text);
  return Object.fromEntries(Object.entries(SHAPES).map(([shape, patterns]) =>
    [shape, patterns.reduce((sum, pattern) => sum + (code.match(pattern)?.length ?? 0), 0)]));
}

/** What a tree of counts owes its budget: files over it (a regression) and files under it (a budget to lower). */
export function compareToBudget(counts, budget, shapes = Object.keys(SHAPES)) {
  const over = [];
  const under = [];
  for (const shape of shapes) {
    const files = new Set([...Object.keys(counts[shape] ?? {}), ...Object.keys(budget[shape] ?? {})]);
    for (const file of [...files].sort()) {
      const found = counts[shape]?.[file] ?? 0;
      const allowed = budget[shape]?.[file] ?? 0;
      if (found > allowed) over.push({ shape, file, found, allowed });
      else if (found < allowed) under.push({ shape, file, found, allowed });
    }
  }
  return { over, under };
}

const SKIPPED = /(?:\.test\.|\.spec\.|\.d\.ts$|[\\/]i18n[\\/])/u;

function sourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(target, out);
    else if (/\.tsx?$/u.test(entry.name) && !SKIPPED.test(target)) out.push(target);
  }
  return out;
}

export function countTree(root) {
  const counts = Object.fromEntries(Object.keys(SHAPES).map((shape) => [shape, {}]));
  for (const file of sourceFiles(root).sort()) {
    const found = lifecycleShapes(fs.readFileSync(file, "utf8"));
    const name = path.relative(root, file).split(path.sep).join("/");
    for (const [shape, count] of Object.entries(found)) if (count) counts[shape][name] = count;
  }
  return counts;
}

function findStandaloneTlaFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist" || entry.name === "target" || entry.name === "_build") {
      continue;
    }
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) findStandaloneTlaFiles(target, out);
    else if (entry.name.endsWith(".tla")) out.push(target);
  }
  return out;
}

function main() {
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const tlaFiles = findStandaloneTlaFiles(repo);
  if (tlaFiles.length) {
    for (const file of tlaFiles) {
      console.error(`${path.relative(repo, file)}: standalone .tla specs drift from implementation and are forbidden. ` +
        "Encode formal invariants directly in packages/core-mbt/mbt/*.mbt and verify them with `pnpm run moon:check` (`moon prove`).");
    }
    process.exitCode = 1;
    return;
  }
  const root = path.join(repo, "apps/web/src");
  const budgetFile = path.join(repo, "apps/web/lifecycle-budget.json");
  const counts = countTree(root);
  if (process.argv.includes("--write")) {
    fs.writeFileSync(budgetFile, `${JSON.stringify(counts, null, 2)}\n`);
    console.log(`Wrote ${path.relative(repo, budgetFile)}`);
    return;
  }
  const { over, under } = compareToBudget(counts, JSON.parse(fs.readFileSync(budgetFile, "utf8")));
  for (const { shape, file, found, allowed } of over) {
    console.error(`apps/web/src/${file}: ${found} ${shape}, budget ${allowed}. This shape lets state outlive its scope; ` +
      "see scripts/check-lifecycle-ratchet.mjs for what to write instead.");
  }
  for (const { shape, file, found, allowed } of under) {
    console.error(`apps/web/src/${file}: ${found} ${shape}, budget ${allowed}. Lower the budget: ` +
      "node scripts/check-lifecycle-ratchet.mjs --write");
  }
  if (over.length || under.length) {
    process.exitCode = 1;
    return;
  }
  const total = (shape) => Object.values(counts[shape]).reduce((sum, count) => sum + count, 0);
  console.log(`OK: lifecycle shapes within budget (${Object.keys(SHAPES).map((shape) => `${shape} ${total(shape)}`).join(", ")})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
