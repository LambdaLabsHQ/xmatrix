#!/usr/bin/env node
/**
 * Whole-repo structural boundary gate enforcing the Live Document de-messaging
 * invariants documented in `docs/architecture/live-document-boundaries.md`:
 *
 *   1. Zero generic unanchored Hub system-notice helpers (`appendHubNotice`,
 *      `publishSystemNotice`) or standalone message writes for retired
 *      in-place transition kinds (`xmatrix.questionnaire.withdrawn`,
 *      `xmatrix.system.parameter-control`, `xmatrix.system.turn-retry`,
 *      `xmatrix.system.settings-ready`) anywhere in `packages/hub/src/`.
 *      Questionnaire-answer runtime wakes must use the protocol-owned
 *      `QUESTIONNAIRE_ANSWER_KIND` constant (never a drifted local literal) and
 *      must classify as `agent_inbox_wake`, never as a readable Document Block.
 *   2. Single Agent Inbox write boundary & human live/document isolation:
 *      - Only `packages/hub/src/agent-inbox.ts` may instantiate `PostgresAgentInboxRepository`.
 *      - No append-time mirror. Runtime instruction ids and metadata must
 *        be refused at the PostgreSQL document append authority.
 *      - `packages/hub/src/runtime-transport/human-port.ts` must gate live human
 *        delivery on `isNonDocumentRuntimeRecord(`.
 *      - `packages/hub/src/channel-document-adapter.ts` must gate `isVisibleDocumentChunk`
 *        on `isDocumentBlockRecord(`.
 *      - `data.agent_inbox` must stay registered in channel deletion, cross-Space
 *        channel move, Space deletion, and shard movement manifests.
 *   3. Zero scattered client-side runtime blacklists in `apps/web/src/`:
 *      - Web/Voice modules must delegate to `@xmatrix/protocol`
 *        (`isDocumentBlockRecord`, `isNonDocumentRuntimeRecord`, `isSettledSystemTransitionRecord`),
 *        never re-declaring local `isSettledSystemTransition*` helpers, ad-hoc
 *        `isNornAskProgramMessage(` timeline filters, or `metadata.kind === "xmatrix.questionnaire.withdrawn"`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { stripComments, walkFiles } from "./check-declarative-control-invariants.mjs";

function tsFiles(dir) {
  return walkFiles(
    dir,
    (name) => /\.(?:ts|tsx)$/u.test(name) && !/\.(?:test|spec|d)\./u.test(name),
  ).sort();
}

export function scanLiveDocumentBoundaries(repoRoot) {
  const violations = [];
  const readCode = (rel) => {
    const full = path.join(repoRoot, rel);
    return fs.existsSync(full) ? stripComments(fs.readFileSync(full, "utf8")) : "";
  };

  // 1. Hub production code: zero unanchored system-notice helpers or retired transition message appends.
  const hubForbidden = [
    { re: /\bmirrorAgentInboxWake\b/u, label: "retired append-time Agent Inbox mirror" },
    { re: /["'`]xmatrix\.(?:switch-continuation|capacity-retry|system\.(?:page-co-write|norn-end-wake|connector-receipt-wake))["'`]/u,
      label: "runtime instruction message kind" },
    { re: /\bappendHubNotice\b/u, label: "generic unanchored `appendHubNotice` helper" },
    { re: /\bpublishSystemNotice\b/u, label: "chat-room `publishSystemNotice` helper" },
    { re: /["'`]xmatrix\.questionnaire\.withdrawn["'`]/u, label: "retired `xmatrix.questionnaire.withdrawn` standalone message write" },
    { re: /["'`]xmatrix\.system\.parameter-control["'`]/u, label: "retired `xmatrix.system.parameter-control` standalone message write" },
    { re: /["'`]xmatrix\.system\.turn-retry["'`]/u, label: "retired `xmatrix.system.turn-retry` standalone message write" },
    { re: /["'`]xmatrix\.system\.settings-ready["'`]/u, label: "retired `xmatrix.system.settings-ready` standalone message write" },
    { re: /["'`]xmatrix\.questionnaire_answer\.v1["'`]/u, label: "local questionnaire-answer metadata literal (import `QUESTIONNAIRE_ANSWER_KIND` from `@xmatrix/protocol`)" },
    { re: /["'`]Message recalled["'`]/u, label: "chat-room `Message recalled` placeholder" },
    { re: /["'`][^"'`]*\(recalled\)[^"'`]*["'`]/u, label: "chat-room `(recalled)` tombstone placeholder" },
  ];
  for (const full of tsFiles(path.join(repoRoot, "packages/hub/src"))) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const code = stripComments(fs.readFileSync(full, "utf8"));
    for (const { re, label } of hubForbidden) {
      if (re.test(code)) {
        violations.push(`${rel}: forbidden ${label}; mutate the target Document Block in place instead`);
      }
    }
    if ((rel === "packages/hub/src/questionnaire-answer-inbox.ts" || rel === "packages/hub/src/agent-inbox.ts") &&
        /\b(?:dispatchProductMessageAppend|appendChannelMessage|postgresMessageAppend|appendMessage)\b/u.test(code)) {
      violations.push(`${rel}: an answer cannot append a document block, including for legacy sockets`);
    }
    if (rel !== "packages/hub/src/agent-inbox.ts" && /\bnew\s+PostgresAgentInboxRepository\b/u.test(code)) {
      violations.push(`${rel}: only \`packages/hub/src/agent-inbox.ts\` may instantiate \`PostgresAgentInboxRepository\``);
    }
  }

  // 2. Mandatory Hub & DB lifecycle boundary wiring.
  const requiredBindings = [
    {
      file: "packages/hub/src/agent-inbox.ts",
      mustContain: "new PostgresAgentInboxRepository(",
      reason: "Hub Agent inbox boundary must persist runtime wakes into `data.agent_inbox`",
    },
    {
      file: "packages/protocol/src/channel-activity.ts",
      mustContain: "isQuestionnaireAnswerMetadata(metadata)",
      reason: "Questionnaire-answer runtime envelopes must classify as `agent_inbox_wake`, never as readable Document Blocks",
    },
    {
      file: "packages/db/src/message-control.ts",
      mustContain: "enqueueQuestionnaireAnswer(transaction,",
      reason: "Questionnaire answers must settle the card block in place and write an Agent Inbox wake, never append a Channel message row",
    },
    {
      file: "packages/hub/src/questionnaire-answer-inbox.ts",
      mustContain: "deliverAgentInboxWake",
      reason: "Questionnaire-answer wakes must be delivered as typed runtime frames to the parked Instance",
    },
    {
      file: "packages/hub/src/postgres-message-authority.ts",
      mustContain: "extractAgentInboxWakeSpec(",
      reason: "The document append authority must reject runtime instruction metadata",
    },
    {
      file: "packages/hub/src/postgres-message-authority.ts",
      mustContain: "AGENT_INBOX_INSTRUCTIONS.idPrefix",
      reason: "Reserve inbox ids so document acks cannot be mistaken for instruction acks",
    },
    {
      file: "packages/db/src/norn-programs.ts",
      mustContain: "INSERT INTO data.agent_inbox",
      reason: "Agent questions must commit their source with the first ledger pass",
    },
    {
      file: "packages/hub/src/channel-messages.ts",
      mustContain: "isNonDocumentRuntimeRecord(",
      reason: "Human live delivery and push notifications must exclude non-document runtime records",
    },
    {
      file: "packages/hub/src/runtime-transport/human-port.ts",
      mustContain: "isNonDocumentRuntimeRecord(",
      reason: "`HumanRuntimeTransport.deliverChannelMessage` must drop non-document runtime records",
    },
    {
      file: "packages/hub/src/channel-document-adapter.ts",
      mustContain: "isDocumentBlockRecord(",
      reason: "Blockless `/doc` projection must filter storage rows via `isDocumentBlockRecord`",
    },
    {
      file: "packages/db/src/table-lifecycle-registry.ts",
      mustContain: "\"data.agent_inbox\"",
      reason: "`data.agent_inbox` must stay registered in the declarative PG lifecycle table registry",
    },
    {
      file: "packages/db/src/table-lifecycle-registry.ts",
      mustContain: "channel_move_agent_inbox_v1",
      reason: "`data.agent_inbox` must stay registered in cross-Space channel move steps",
    },
    {
      file: "packages/db/src/channel-deletion.ts",
      mustContain: "./table-lifecycle-registry.js",
      reason: "channel deletion must read purge manifests from the single declarative table lifecycle registry",
    },
    {
      file: "packages/db/src/space-control.ts",
      mustContain: "./table-lifecycle-registry.js",
      reason: "cross-Space channel move must read move steps from the single declarative table lifecycle registry",
    },
    {
      file: "packages/db/src/space-deletion.ts",
      mustContain: "./table-lifecycle-registry.js",
      reason: "Space deletion must read purge manifests from the single declarative table lifecycle registry",
    },
    {
      file: "packages/db/src/page-control.ts",
      mustContain: "./table-lifecycle-registry.js",
      reason: "Page removal must read dependent tables from the single declarative table lifecycle registry",
    },
    {
      file: "packages/db/scripts/space-shard-move.mjs",
      mustContain: "\"agent_inbox\"",
      reason: "`agent_inbox` must stay registered in online Space shard movement tables",
    },
    {
      file: "packages/hub/src/document-work-dispatch.ts",
      mustContain: "planDocumentWorkDelivery(",
      reason: "Unified Hub document work dispatcher must delegate routing to the Z3-proved `planDocumentWorkDelivery` core",
    },
    {
      file: "packages/hub/src/document-work-dispatch.ts",
      mustContain: "decideTargetedDeliveryOutcome(",
      reason: "Unified targeted delivery fallback combinator must enforce Z3-proved exclusivity via `decideTargetedDeliveryOutcome`",
    },
    {
      file: "packages/hub/src/page-change-delivery.ts",
      mustContain: "planDocumentWork(",
      reason: "Page edit wake policy must flow through the unified Z3-backed `planDocumentWork` core",
    },
    {
      file: "packages/hub/src/space-dream.ts",
      mustContain: "withTargetedDeliveryFallback",
      reason: "Memory Dream live-instance reuse must enforce targeted delivery exclusivity via `withTargetedDeliveryFallback`",
    },
    {
      file: "packages/hub/src/registration-launch-dispatch.ts",
      mustContain: "withTargetedDeliveryFallback",
      reason: "`@target?` / `reuse:idle` live reuse must enforce targeted delivery exclusivity via `withTargetedDeliveryFallback`",
    },
    {
      file: "packages/hub/src/channel-messages.ts",
      mustContain: "receiptVerified",
      reason: "`deliverTargetedAgentWorkMessage` must report explicit `receiptVerified` so unparsed/failed runtime receipts are never treated as confirmed socket absence",
    },
    {
      file: "packages/hub/src/channel-messages.ts",
      mustContain: "planDocumentWorkPolicy(",
      reason: "Channel edit and Flow comment work planning must delegate to the Z3-backed `planDocumentWork` policy core",
    },
    {
      file: "packages/hub/src/document-comment-delivery.ts",
      mustContain: "createDocumentWorkDispatcher",
      reason: "Flow comment delivery must orchestrate durable inbox persistence, live delivery, resting wake, and human push through `createDocumentWorkDispatcher`",
    },
    {
      file: "packages/hub/src/document-comment-delivery.ts",
      mustContain: "persistDocumentCommentInboxWakes(",
      reason: "Flow comment Agent work must persist durable `data.agent_inbox` entries before live delivery so disconnected sockets replay on reconnect",
    },
    {
      file: "packages/hub/src/document-comment-delivery.ts",
      mustContain: "pushToPeople(",
      reason: "Flow comments and replies addressing humans must deliver push notifications via `pushToPeople`",
    },
    {
      file: "apps/web/src/components/dashboard/mention-directory.ts",
      mustContain: "resolveMentionAddressPolicy(",
      reason: "Web MentionDirectory resolver must delegate multi-instance conflict immunity to Z3-proved `resolveMentionAddressPolicy`",
    },
    {
      file: "apps/web/src/components/dashboard/mention-read-state.ts",
      mustContain: "buildMentionDirectory(",
      reason: "Web mention read index must construct its two-tier address table through `buildMentionDirectory`",
    },
    {
      file: "apps/web/src/components/dashboard/mention-read-state.ts",
      mustContain: "createMentionAddressResolver(",
      reason: "Web written mention resolution must route through the Z3-backed `createMentionAddressResolver`",
    },
    {
      file: "packages/db/src/channel-catalog.ts",
      mustContain: "head.recalled_at IS NULL",
      reason: "Channel catalog head preview must skip removed/recalled blocks and fall back to still-visible document prose",
    },
    {
      file: "packages/db/src/page-conversations.ts",
      mustContain: "m.recalled_at IS NULL",
      reason: "Page-linked conversation preview must skip removed/recalled blocks",
    },
  ];
  for (const { file, mustContain, reason } of requiredBindings) {
    const code = readCode(file);
    if (!code.includes(mustContain)) {
      violations.push(`${file}: missing required Live Document boundary \`${mustContain}\` (${reason})`);
    }
  }

  // 3. Web/Voice production code: zero local transition blacklists or field-drifted kind checks.
  const webForbidden = [
    {
      re: /\b(?:function|const|let)\s+isSettledSystemTransition(?:Log|Record)?\b/u,
      label: "Web-local `isSettledSystemTransition*` blacklist (import `isSettledSystemTransitionRecord` from `@xmatrix/protocol`)",
    },
    {
      re: /\bisNornAskProgramMessage\s*\(/u,
      label: "ad-hoc `isNornAskProgramMessage(` filter in Web (use `isDocumentBlockRecord` / `isNonDocumentRuntimeRecord` from `@xmatrix/protocol`)",
    },
    {
      re: /["'`]xmatrix\.questionnaire\.withdrawn["'`]/u,
      label: "drifted `xmatrix.questionnaire.withdrawn` metadata check in Web",
    },
    {
      re: /["'`]xmatrix\.questionnaire_answer\.v1["'`]/u,
      label: "local questionnaire-answer metadata literal in Web (import `QUESTIONNAIRE_ANSWER_KIND` from `@xmatrix/protocol`)",
    },
    {
      re: /["'`]Message recalled["'`]/u,
      label: "chat-room `Message recalled` placeholder in Web",
    },
    {
      re: /This message was recalled/u,
      label: "chat-room `This message was recalled` tombstone in Web",
    },
    {
      re: /["'`]Confirm recall["'`]/u,
      label: "chat-room `Confirm recall` menu copy in Web (use live-document delete semantics)",
    },
  ];
  for (const full of tsFiles(path.join(repoRoot, "apps/web/src"))) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const code = stripComments(fs.readFileSync(full, "utf8"));
    for (const { re, label } of webForbidden) {
      if (re.test(code)) {
        violations.push(`${rel}: forbidden ${label}`);
      }
    }
  }

  // 4. MoonBit & Rust CLI production code: zero chat-room recall tombstones.
  const recallTombstoneRe = /["'`](?:Message recalled|\[message recalled\]|\s*\(recalled\)\s*)["'`]/u;
  for (const full of walkFiles(path.join(repoRoot, "apps/web/mbt"), (name) => name.endsWith(".mbt") && !name.endsWith("_wbtest.mbt") && !name.endsWith("_test.mbt"))) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    if (recallTombstoneRe.test(fs.readFileSync(full, "utf8"))) {
      violations.push(`${rel}: forbidden chat-room recall tombstone placeholder`);
    }
  }
  for (const full of walkFiles(path.join(repoRoot, "packages/cli-rs/crates"), (name) => name.endsWith(".rs") && !name.includes("test"))) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const raw = fs.readFileSync(full, "utf8");
    const prod = raw.split(/\n#\[cfg\(test\)\]/u)[0] ?? raw;
    if (recallTombstoneRe.test(prod)) {
      violations.push(`${rel}: forbidden chat-room recall tombstone placeholder`);
    }
  }

  return violations;
}

function main() {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const violations = scanLiveDocumentBoundaries(repoRoot);
  for (const violation of violations) {
    console.error(`live-document-boundary: ${violation}`);
  }
  if (violations.length > 0) {
    process.exitCode = 1;
    return;
  }
  console.log("OK: Live Document de-messaging boundaries verified (0 violations).");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
