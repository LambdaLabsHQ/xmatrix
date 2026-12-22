#!/usr/bin/env node
/**
 * Whole-repo structural boundary & single-source-of-truth gate guarding against
 * imperative chat-command leaks across Web UI, Hub, CLI/Runtime, Prompts, and Skills.
 *
 * Enforces the Tier 1 & Tier 3 invariants documented in
 * `docs/architecture/formal-verification-practice.md`:
 *   - Single persistence write boundary: `packages/hub/src/postgres-message-authority.ts`
 *     is the ONLY file allowed to call `PostgresMessageRepository.append` / `edit`, and
 *     it MUST invoke `evaluateMessageAdmission` before commit.
 *   - Cross-language SSOT parity: `packages/protocol/src/channel-control-contract.json`
 *     matches `message-interaction-grammar.json`, Rust CLI `runtime_say_marker.rs` /
 *     `marked_control.rs`, and Agent prompts/skills.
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
export function stripComments(text) {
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

export function walkFiles(dir, predicate, skipDirs = new Set()) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, predicate, skipDirs));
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
 * Whole-repo structural boundary & cross-language SSOT invariant checks beyond `apps/web/src/components/`:
 *   1. Single persistence write boundary: ONLY `packages/hub/src/postgres-message-authority.ts`
 *      may call `PostgresMessageRepository` append/edit, and it MUST call `evaluateMessageAdmission(`
 *      inside both `postgresMessageAppend` and `postgresMessageMutation`.
 *   2. Cross-language SSOT parity: `packages/protocol/src/channel-control-contract.json` matches
 *      `message-interaction-grammar.json` (`retired: true` on every retired rule), Hub agent reconcile
 *      route, Web deletion dialog, and Rust CLI embedded contract checks.
 *   3. Zero imperative Hub execution/backdoors or retired runtime advice notices.
 *   4. Zero imperative Agent runtime verbs (`⟦doc agent ...⟧`, `MarkedControl::AgentAction`) or
 *      imperative teaching in Prompts, Skills, and CLI send help.
 */
export function scanWholeRepoDeclarativeInvariants(repoRoot) {
  const violations = [];
  const read = (rel) => {
    const full = path.join(repoRoot, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
  };

  // 1. Single persistence boundary + SSOT contract parity checks.
  const contractRaw = read("packages/protocol/src/channel-control-contract.json");
  if (!contractRaw) {
    violations.push("packages/protocol/src/channel-control-contract.json: missing canonical cross-language control contract");
  } else {
    const contract = JSON.parse(contractRaw);
    const grammar = JSON.parse(read("packages/protocol/src/message-interaction-grammar.json") || "{\"rules\":[]}");
    const grammarById = new Map((grammar.rules || []).map((r) => [r.id, r]));
    const contractRetired = new Set(contract.retiredChatControlRuleIds || []);
    for (const ruleId of contractRetired) {
      const rule = grammarById.get(ruleId);
      if (!rule || rule.retired !== true) {
        violations.push(`packages/protocol/src/message-interaction-grammar.json: rule \`${ruleId}\` listed in channel-control-contract.json must have \`"retired": true\``);
      }
    }
    for (const rule of grammar.rules || []) {
      if (rule.retired === true && !contractRetired.has(rule.id)) {
        violations.push(`packages/protocol/src/channel-control-contract.json: missing retired grammar rule \`${rule.id}\` from retiredChatControlRuleIds`);
      }
    }
    const boundaryFile = contract.singleMessageWriteBoundary?.file || "packages/hub/src/postgres-message-authority.ts";
    const boundaryCode = stripComments(read(boundaryFile));
    const admissionCalls = (boundaryCode.match(/\bevaluateMessageAdmission\s*\(/gu) || []).length;
    if (admissionCalls < 2) {
      violations.push(`${boundaryFile}: single persistence boundary must enforce \`evaluateMessageAdmission(\` in both append and edit paths (found ${admissionCalls})`);
    }
    const appPresentationCalls = (boundaryCode.match(/\bhasValidAppMessagePresentation\s*\(/gu) || []).length;
    if (appPresentationCalls < 2) {
      violations.push(`${boundaryFile}: single persistence boundary must enforce \`hasValidAppMessagePresentation(\` in both append and app-fact update paths (found ${appPresentationCalls})`);
    }
    const connectorProviderCode = stripComments(read("packages/hub/src/connectors/provider.ts"));
    if (/\bcard\?:\s*EventCard\b/u.test(connectorProviderCode) || !/\bcard:\s*EventCard\b/u.test(connectorProviderCode)) {
      violations.push("packages/hub/src/connectors/provider.ts: `ConnectorEvent.card` must be required (`card: EventCard`), never optional");
    }
    const connectorCardCode = stripComments(read("packages/protocol/src/connector-event-card.ts"));
    if (/\bLEGACY_SKIP_PROVIDERS\b/u.test(connectorCardCode)) {
      violations.push("packages/protocol/src/connector-event-card.ts: provider-specific skip lists (`LEGACY_SKIP_PROVIDERS`) are forbidden; fallback card rendering must stay connector-agnostic");
    }
    // No other Hub production file may directly call PostgresMessageRepository.append/edit.
    for (const full of productionFiles(path.join(repoRoot, "packages/hub/src")).sort()) {
      const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
      if (rel === boundaryFile) continue;
      const code = stripComments(fs.readFileSync(full, "utf8"));
      if (/\bnew\s+PostgresMessageRepository\b[\s\S]{0,160}\.(?:append|edit)\s*\(/u.test(code)) {
        violations.push(`${rel}: bypasses single persistence boundary \`${boundaryFile}\` by writing directly via PostgresMessageRepository`);
      }
    }
  }

  const bindings = [
    {
      file: "packages/hub/src/index-routes-channel-agent.ts",
      mustContain: "if (authUser.agentRun)",
      reason: "Collaborator reconcile route must reject imperative action payloads from Agent runs (declaration-only).",
    },
    {
      file: "apps/web/src/components/dashboard/channel-deletion-dialog.tsx",
      mustContain: "channel_collaborators_reconcile(",
      reason: "Channel deletion stop-all must call declarative collaborator reconcile API, never /stop all.",
    },
    {
      file: "packages/cli-rs/crates/runtime/src/runtime_say_marker.rs",
      mustContain: "channel-control-contract.json",
      reason: "Rust CLI marked-doc parser tests must embed and verify the canonical channel-control-contract.json SSOT.",
    },
  ];
  for (const { file, mustContain, reason } of bindings) {
    const text = stripComments(read(file));
    if (!text.includes(mustContain)) {
      violations.push(`${file}: missing required boundary binding \`${mustContain}\` (${reason})`);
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

  // 4. Prompts, Skills, and published Guides: zero active imperative agent control instructions.
  const guidanceFiles = [
    ...walkFiles(path.join(repoRoot, "packages/cli-rs/crates/core/prompts"), (n) => n.endsWith(".md")),
    ...walkFiles(path.join(repoRoot, "apps/web/public/skills"), (n) => n.endsWith(".md")),
    ...walkFiles(path.join(repoRoot, "docs/guide"), (n) => n.endsWith(".md")),
  ];
  const guidanceForbidden = [
    { re: /⟦doc agent\b/u, label: "imperative ⟦doc agent ...⟧ marked control" },
    { re: /@<[^>]+>:<[^>]+>:stop\b/u, label: "imperative @<agent>:<N>:stop instruction" },
    { re: /@<[^>]+>:<[^>]+>:reborn\b/u, label: "imperative @<agent>:<N>:reborn instruction" },
    { re: /@<[^>]+>:<[^>]+>:handoff:@/u, label: "imperative :handoff:@ instruction" },
    { re: /@[a-z][a-z0-9_-]*:\d+:(?:stop|kill|reborn|handoff|interrupt)\b/u, label: "concrete retired imperative instance control" },
    { re: /@[a-z][a-z0-9_-]*:\d+\s+\/(?:model|effort|reasoning|goal)\b/u, label: "concrete retired slash control" },
    { re: /^\s*\/stop all\b/mu, label: "imperative /stop all command listing" },
    { re: /^\|\s*`\/stop all`/mu, label: "imperative /stop all table entry" },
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
