#!/usr/bin/env node
/**
 * Whole-repo mechanical ratchet & proof-to-code binding gate guarding against
 * imperative chat-command leaks across Web UI, Hub, CLI/Runtime, Prompts, and Skills.
 *
 * Companion to the Z3-proved formal algebra in
 * `packages/core-mbt/mbt/collaborator_reconcile.mbt`:
 *   - `collaborator_ui_control_channel`
 *   - `collaborator_birthplace_sync_plan`
 *   - `collaborator_birthplace_edit_dispatch`
 *   - `collaborator_chat_control_policy` (zero backdoors)
 *   - `collaborator_message_admission_policy` (fail-closed before commit)
 *   - `collaborator_agent_control_channel` (declarative agent control only)
 *   - `collaborator_usage_limit_handoff_channel` (declarative usage-limit handoff)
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
  "(?:sendLifecycleMention|sendChannelMessage|onRunChannelCommand|onRunCommand|onPrefillCommand|onComposeMention|openTailDraft|xmatrixApiRequest)";

const IMPERATIVE_SHAPES = {
  imperativeStopSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::stop\\b|\\/(?:stop|kill)\\b|agentInstanceStopBody)`, "gu"),
    /\bbody\s*:\s*["'`]\s*\/(?:stop|kill)\b/gu,
    /\bsendLifecycleMention\s*\(\s*body\b/gu,
    /`[@＠]\$\{[^}]+\}:\$\{[^}]+\}:stop`/gu,
  ],
  imperativeRebornSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::reborn\\b|rebornBody\\b)`, "gu"),
    /`[@＠]\$\{[^}]+\}:\$\{[^}]+\}:reborn`/gu,
  ],
  imperativeInterruptSend: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*(?::interrupt\\b|\\/interrupt\\b|interruptCommand\\b)`, "gu"),
  ],
  imperativeHandoffPrefill: [
    new RegExp(`\\b${EMIT_CALL}\\s*\\([^;\\n]*:handoff:`, "gu"),
    /\binsertHandoff\s*\(/gu,
    /`\$\{[^}]+\}:handoff:@/gu,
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

function walkFiles(dir, predicate) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, predicate));
    else if (predicate(entry.name, full)) out.push(full);
  }
  return out;
}

function productionFiles(dir) {
  return walkFiles(
    dir,
    (name) => /\.(?:ts|tsx)$/u.test(name) && !/\.(?:test|spec|d)\./u.test(name),
  );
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

/**
 * Whole-repo structural & surface invariant checks beyond `apps/web/src/components/`:
 *   1. Proof-to-code binding: Hub HTTP & WS message admission MUST call Z3-backed `evaluateMessageAdmission`.
 *   2. Zero imperative Hub execution/backdoors: no `internalUsageLimitHandoff`, no `:handoff:@auto` chat emit,
 *      no `:stop`/`/stop`/`:reborn` advice strings in Hub or CLI runtime notices.
 *   3. Zero imperative Agent runtime verbs: no `⟦doc agent stop|...⟧`, `MarkedControl::AgentAction`, or `parse_agent_control`.
 *   4. Zero imperative teaching in Prompts, Skills, and CLI send help.
 */
export function scanWholeRepoDeclarativeInvariants(repoRoot) {
  const violations = [];
  const read = (rel) => {
    const full = path.join(repoRoot, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
  };

  // 1. Proof-to-code binding checks (Z3 models must stay wired into real system boundaries).
  const bindings = [
    {
      file: "packages/hub/src/index-routes-channel-messages.ts",
      mustContain: "evaluateMessageAdmission(",
      reason: "HTTP message append/edit routes must enforce Z3-proved fail-closed admission before DB commit.",
    },
    {
      file: "packages/hub/src/runtime-transport/runtime-messages.ts",
      mustContain: "evaluateMessageAdmission(",
      reason: "Runtime WebSocket message append must enforce Z3-proved fail-closed admission before DB commit.",
    },
    {
      file: "packages/hub/src/runtime-transport/postgres-agent-instance-port.ts",
      mustContain: "collaboratorUsageLimitHandoffChannel(",
      reason: "Usage-limit auto-handoff must route through Z3-proved declarative reconcile channel.",
    },
    {
      file: "packages/hub/src/index-routes-channel-agent.ts",
      mustContain: "collaboratorAgentControlChannel(",
      reason: "Collaborator reconcile route must enforce Z3-proved declarative-only control for Agent runs.",
    },
    {
      file: "apps/web/src/components/dashboard/channel-deletion-dialog.tsx",
      mustContain: "channel_collaborators_reconcile(",
      reason: "Channel deletion stop-all must call declarative collaborator reconcile API, never /stop all.",
    },
  ];
  for (const { file, mustContain, reason } of bindings) {
    const text = stripComments(read(file));
    if (!text.includes(mustContain)) {
      violations.push(`${file}: missing required proof binding \`${mustContain}\` (${reason})`);
    }
  }

  // 2. Hub production code: zero imperative chat emissions, backdoors, or advice notices.
  const hubFiles = productionFiles(path.join(repoRoot, "packages/hub/src"));
  const hubForbidden = [
    { re: /\binternalUsageLimitHandoff\b/u, label: "internalUsageLimitHandoff backdoor" },
    { re: /\ballow_internal_system_handoff\b/u, label: "allow_internal_system_handoff backdoor" },
    { re: /:\$\{[^}]+\}:handoff:@auto/u, label: "imperative :handoff:@auto chat command emission" },
    { re: /stop it with \$\{[^}]+\}:stop/u, label: "stalled notice advising :stop" },
    { re: /Start it again with \$\{[^}]+\}:reborn/u, label: "notice advising :reborn" },
    { re: /使用 \/stop|未转为 \/stop/u, label: "interrupt notice advising /stop" },
  ];
  for (const full of hubFiles.sort()) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const code = stripComments(fs.readFileSync(full, "utf8"));
    for (const { re, label } of hubForbidden) {
      if (re.test(code)) violations.push(`${rel}: forbidden ${label}`);
    }
  }
  const postCommit = stripComments(read("packages/hub/src/product-message-post-commit.ts"));
  for (const deadFn of [
    "dispatchProductAgentInterventionAfterAuthorityMessage",
    "dispatchProductAgentTurnInterruptAfterAuthorityMessage",
    "dispatchProductAgentControlAfterAuthorityMessage",
    "dispatchProductAgentMentionsAfterAuthorityMessage",
  ]) {
    if (postCommit.includes(deadFn)) {
      violations.push(`packages/hub/src/product-message-post-commit.ts: dead imperative executor \`${deadFn}\` must not run post-commit`);
    }
  }

  // 3. CLI / Runtime Rust sources: zero imperative `doc agent` controls or `/stop` / `:reborn` runtime advice.
  const rustFiles = walkFiles(
    path.join(repoRoot, "packages/cli-rs/crates"),
    (name, full) =>
      name.endsWith(".rs") &&
      !full.includes("/tests/") &&
      !name.endsWith("_test.rs"),
  );
  const rustForbidden = [
    { re: /\bMarkedControl::AgentAction\b/u, label: "retired MarkedControl::AgentAction imperative control" },
    { re: /\bfn\s+parse_agent_control\b/u, label: "retired parse_agent_control parser" },
    { re: /use \/stop instead/u, label: "runtime notice advising /stop" },
    { re: /`:reborn` to resume/u, label: "runtime notice advising :reborn" },
    { re: /`@deepseek:3:reborn`/u, label: "CLI error advising :reborn" },
  ];
  for (const full of rustFiles.sort()) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const text = fs.readFileSync(full, "utf8");
    for (const { re, label } of rustForbidden) {
      if (re.test(text)) violations.push(`${rel}: forbidden ${label}`);
    }
  }

  // 4. Prompts, Skills, and CLI send help: zero active imperative agent control instructions.
  const guidanceFiles = [
    ...walkFiles(path.join(repoRoot, "packages/cli-rs/crates/core/prompts"), (n) => n.endsWith(".md")),
    ...walkFiles(path.join(repoRoot, "packages/cli-rs/crates/args/help"), (n) => n.endsWith(".txt")),
    ...walkFiles(path.join(repoRoot, "apps/web/public/prompts"), (n) => n.endsWith(".md")),
    ...walkFiles(path.join(repoRoot, "apps/web/public/skills"), (n) => n.endsWith(".md")),
  ];
  const guidanceForbidden = [
    { re: /⟦doc agent\b/u, label: "imperative ⟦doc agent ...⟧ marked control" },
    { re: /@<[^>]+>:<[^>]+>:stop\b/u, label: "imperative @<agent>:<N>:stop instruction" },
    { re: /@<[^>]+>:<[^>]+>:reborn\b/u, label: "imperative @<agent>:<N>:reborn instruction" },
    { re: /@<[^>]+>:<[^>]+>:handoff:@/u, label: "imperative :handoff:@ instruction" },
    { re: /^\s*\/stop all\b/mu, label: "imperative /stop all command listing" },
  ];
  for (const full of guidanceFiles.sort()) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const text = fs.readFileSync(full, "utf8");
    for (const { re, label } of guidanceForbidden) {
      if (re.test(text)) violations.push(`${rel}: forbidden ${label}`);
    }
  }

  return violations;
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
  const wholeRepoViolations = scanWholeRepoDeclarativeInvariants(repoRoot);
  for (const violation of wholeRepoViolations) {
    console.error(`declarative-control-invariant: ${violation}`);
  }
  if (over.length || under.length || wholeRepoViolations.length) {
    process.exitCode = 1;
    return;
  }
  const totals = Object.entries(counts)
    .map(([shape, map]) => `${shape}=${Object.values(map).reduce((a, b) => a + b, 0)}`)
    .join(" ");
  console.log(`Declarative control invariant ratchet ok: ${totals} wholeRepoViolations=0`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
