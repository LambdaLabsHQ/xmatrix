import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { scanLiveDocumentBoundaries } from "../../../scripts/check-live-document-boundaries.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

test("whole-repo Live Document boundary scan passes on the production repository", () => {
  assert.deepEqual(scanLiveDocumentBoundaries(repoRoot), []);
});

test("scanLiveDocumentBoundaries rejects reintroduced unanchored Hub notices and Web-local transition blacklists", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xmatrix-live-doc-guard-"));
  try {
    const write = (rel, content) => {
      const full = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    };
    write("packages/protocol/src/channel-activity.ts", "isQuestionnaireAnswerMetadata(metadata);");
    write("packages/db/src/message-control.ts", "enqueueQuestionnaireAnswer(transaction, input);");
    write("packages/hub/src/questionnaire-answer-inbox.ts", "deliverAgentInboxWake(x);");
    write("packages/hub/src/agent-inbox.ts", "export const ok = new PostgresAgentInboxRepository(db);");
    write("packages/hub/src/channel-messages.ts", "isNonDocumentRuntimeRecord(x); const receiptVerified = true; planDocumentWorkPolicy(x);");
    write("packages/hub/src/postgres-message-authority.ts", "AGENT_INBOX_INSTRUCTIONS.idPrefix; extractAgentInboxWakeSpec(x);");
    write("packages/db/src/norn-programs.ts", "INSERT INTO data.agent_inbox");
    write("packages/hub/src/runtime-transport/human-port.ts", "isNonDocumentRuntimeRecord(x);");
    write("packages/hub/src/channel-document-adapter.ts", "isDocumentBlockRecord(x);");
    write("packages/db/src/table-lifecycle-registry.ts", "const t = [\"data.agent_inbox\"]; const s = [\"channel_move_agent_inbox_v1\"];");
    write("packages/db/src/channel-deletion.ts", "import { CHANNEL_PURGE_STEPS } from \"./table-lifecycle-registry.js\";");
    write("packages/db/src/space-control.ts", "import { CHANNEL_MOVE_FACT_STEPS } from \"./table-lifecycle-registry.js\";");
    write("packages/db/src/space-deletion.ts", "import { SPACE_PURGE_STEPS } from \"./table-lifecycle-registry.js\";");
    write("packages/db/src/page-control.ts", "import { PAGE_REMOVE_DIRECT_TABLES } from \"./table-lifecycle-registry.js\";");
    write("packages/db/scripts/space-shard-move.mjs", "const t = [\"agent_inbox\"];");
    write("packages/hub/src/document-work-dispatch.ts", "planDocumentWorkDelivery(x); decideTargetedDeliveryOutcome(y);");
    write("packages/hub/src/document-comment-delivery.ts", "createDocumentWorkDispatcher(x); persistDocumentCommentInboxWakes(y); pushToPeople(z);");
    write("packages/hub/src/page-change-delivery.ts", "planDocumentWork(x);");
    write("packages/hub/src/space-dream.ts", "withTargetedDeliveryFallback(x);");
    write("packages/hub/src/registration-launch-dispatch.ts", "withTargetedDeliveryFallback(x);");
    write("apps/web/src/components/dashboard/mention-directory.ts", "resolveMentionAddressPolicy(x);");
    write("apps/web/src/components/dashboard/mention-read-state.ts", "buildMentionDirectory(x); createMentionAddressResolver(y);");
    write("packages/db/src/channel-catalog.ts", "const sql = 'head.recalled_at IS NULL';");
    write("packages/db/src/page-conversations.ts", "const sql = 'm.recalled_at IS NULL';");
    assert.deepEqual(scanLiveDocumentBoundaries(tmp), []);

    write("packages/hub/src/leak.ts", "async function appendHubNotice() { return 'xmatrix.questionnaire.withdrawn'; } const k = 'xmatrix.questionnaire_answer.v1'; const r = 'Message recalled';");
    write("apps/web/src/components/dashboard/bad.ts", "function isSettledSystemTransitionLog(m) { return isNornAskProgramMessage(m.id); } const k = 'xmatrix.questionnaire_answer.v1'; const c = 'Confirm recall';");

    write("packages/hub/src/questionnaire-answer-inbox.ts", "deliverAgentInboxWake(x); dispatchProductMessageAppend(x);");
    write("packages/hub/src/channel-messages.ts", "mirrorAgentInboxWake(); isNonDocumentRuntimeRecord(x);");
    const violations = scanLiveDocumentBoundaries(tmp);
    assert.ok(violations.some(v => v.includes("append-time Agent Inbox mirror")));
    assert.ok(violations.some(v => v.includes("an answer cannot append")));
    assert.equal(violations.some((v) => v.includes("appendHubNotice")), true);
    assert.equal(violations.some((v) => v.includes("xmatrix.questionnaire.withdrawn")), true);
    assert.equal(violations.some((v) => v.includes("questionnaire-answer metadata literal")), true);
    assert.equal(violations.some((v) => v.includes("Message recalled")), true);
    assert.equal(violations.some((v) => v.includes("Confirm recall")), true);
    assert.equal(violations.some((v) => v.includes("isSettledSystemTransition")), true);
    assert.equal(violations.some((v) => v.includes("isNornAskProgramMessage")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
