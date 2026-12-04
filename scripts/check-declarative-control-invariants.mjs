#!/usr/bin/env node
/**
 * Whole-repo mechanical ratchet guarding against imperative chat-command leaks
 * in Web UI control surfaces (`apps/web/src/components/`).
 *
 * Companion to the Z3-proved formal algebra in
 * `packages/core-mbt/mbt/collaborator_reconcile.mbt` (`collaborator_ui_control_channel`,
 * `collaborator_birthplace_sync_plan`, `collaborator_birthplace_edit_dispatch`,
 * `collaborator_chat_control_policy`):
 *
 * - Z3 proves the control algebra has zero imperative chat-command transitions.
 * - This static gate scans every production `.ts`/`.tsx` component under
 *   `apps/web/src/components/` so no button, popover, badge, or handler can
 *   silently bypass the proved model by emitting `:stop`, `:reborn`,
 *   `:interrupt`, `:handoff:`, `/model`, `/effort`, `/reasoning`, or `/goal`
 *   into chat-message send or composer-prefill APIs.
 *
 * Counts are checked against `apps/web/declarative-control-budget.json`.
 * New leaks fail CI immediately; removing legacy leaks fails until the budget
 * is lowered (`node scripts/check-declarative-control-invariants.mjs --write`)
 * so counts move monotonically to 0 and never regress.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { compareToBudget } from "./check-lifecycle-ratchet.mjs";

const EMIT_CALL =
  "(?:sendLifecycleMention|sendChannelMessage|onRunChannelCommand|onRunCommand|onPrefillCommand|onComposeMention|openTailDraft)";

const IMPERATIVE_SHAPES = {
  imperativeStopSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::stop\\b|\\/(?:stop|kill)\\b|agentInstanceStopBody)`, "gu"),
    /\bsendLifecycleMention\s*\(\s*body\b/gu,
  ],
  imperativeRebornSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::reborn\\b|rebornBody\\b)`, "gu"),
  ],
  imperativeInterruptSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::interrupt\\b|\\/interrupt\\b|interruptCommand\\b)`, "gu"),
  ],
  imperativeHandoffPrefill: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*:handoff:`, "gu"),
    /\binsertHandoff\s*\(/gu,
  ],
  imperativeModelEffortPrefill: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?:\\/(?:model|effort|reasoning|goal)\\b|prefill\\b)`, "gu"),
  ],
};

/** Strip JS/TS comments while preserving line breaks and string/template literals. */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu, (found) => found.replace(/[^\n]/gu, " "));
}

/** Count imperative UI command emission shapes in one production source file. */
export function declarativeControlLeaks(text) {
  const code = stripComments(text);
  return Object.fromEntries(
    Object.entries(IMPERATIVE_SHAPES).map(([shape, patterns]) => {
      let total = 0;
      for (const pattern of patterns) {
        total += code.match(pattern)?.length ?? 0;
      }
      return [shape, total];
    }),
  );
}

export function compareDeclarativeBudget(counts, budget) {
  return compareToBudget(counts, budget, Object.keys(IMPERATIVE_SHAPES));
}

function productionFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...productionFiles(full));
    else if (/\.(?:ts|tsx)$/u.test(entry.name) && !/\.(?:test|spec|d)\./u.test(entry.name)) out.push(full);
  }
  return out;
}

export function scanDeclarativeControlTree(root) {
  const counts = Object.fromEntries(Object.keys(IMPERATIVE_SHAPES).map((shape) => [shape, {}]));
  for (const file of productionFiles(root).sort()) {
    const rel = path.relative(root, file).replace(/\\/gu, "/");
    const leaks = declarativeControlLeaks(fs.readFileSync(file, "utf8"));
    for (const [shape, count] of Object.entries(leaks)) {
      if (count > 0) counts[shape][rel] = count;
    }
  }
  return counts;
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const webComponentsRoot = path.join(repoRoot, "apps/web/src/components");
  const budgetFile = path.join(repoRoot, "apps/web/declarative-control-budget.json");
  const counts = scanDeclarativeControlTree(webComponentsRoot);

  if (process.argv.includes("--write")) {
    const payload = {
      comment:
        "Monotonic zero-bound ratchet for imperative chat-command leaks in apps/web/src/components/. " +
        "Backed by Z3 formal proofs in packages/core-mbt/mbt/collaborator_reconcile.mbt. " +
        "Lower with `node scripts/check-declarative-control-invariants.mjs --write` as legacy entries are removed; never raise.",
      ...counts,
    };
    fs.writeFileSync(budgetFile, `${JSON.stringify(payload, null, 2)}\n`);
    console.log(`Wrote ${path.relative(repoRoot, budgetFile)}`);
    return;
  }

  const budget = JSON.parse(fs.readFileSync(budgetFile, "utf8"));
  const { over, under } = compareDeclarativeBudget(counts, budget);
  for (const { shape, file, found, allowed } of over) {
    console.error(
      `apps/web/src/components/${file}: ${found} ${shape}, budget ${allowed}. ` +
      "UI controls must dispatch declaratively via collaborator reconcile API (proved in packages/core-mbt/mbt/collaborator_reconcile.mbt), " +
      "never by appending or prefilling imperative chat commands.",
    );
  }
  for (const { shape, file, found, allowed } of under) {
    console.error(
      `apps/web/src/components/${file}: ${found} ${shape}, budget ${allowed}. ` +
      "Lower the ratchet budget: node scripts/check-declarative-control-invariants.mjs --write",
    );
  }
  if (over.length || under.length) {
    process.exitCode = 1;
    return;
  }
  const totals = Object.entries(counts)
    .map(([shape, map]) => `${shape}=${Object.values(map).reduce((a, b) => a + b, 0)}`)
    .join(" ");
  console.log(`Declarative control invariant ratchet ok: ${totals}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
