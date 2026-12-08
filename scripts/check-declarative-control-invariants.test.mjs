import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  compareDeclarativeBudget,
  declarativeControlLeaks,
  scanWholeRepoDeclarativeInvariants,
} from "./check-declarative-control-invariants.mjs";

test("detects imperative stop, reborn, interrupt, handoff, and model/effort UI leaks including raw API calls", () => {
  const sample = [
    "// Comments mentioning sendChannelMessage('@a:1:stop') are ignored",
    "sendLifecycleMention(`@${name}:1:reborn`, instance.id, setBusy);",
    "onRunCommand(`@${name}:interrupt`);",
    "openTailDraft({ initialBody: `@${name}:1:handoff:@` });",
    "onPrefillCommand(`${mention} /effort `);",
    "sendChannelMessage({ body: '@codex:2:stop' });",
    "await xmatrixApiRequest({ url, body: { body: '/stop all' } });",
    "return `@${name}:${ordinal}:stop`;",
  ].join("\n");

  assert.deepEqual(declarativeControlLeaks(sample), {
    imperativeStopSend: 4,
    imperativeRebornSend: 1,
    imperativeInterruptSend: 1,
    imperativeHandoffPrefill: 1,
    imperativeModelEffortPrefill: 1,
  });
});

test("allows declarative reconcile API calls with zero leaks", () => {
  const clean = [
    "await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(id), method: 'POST', body: { action: { kind: 'stop', target } } });",
    "await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(id), method: 'POST', body: { action: { kind: 'stop_all' } } });",
    "await onSelectTagOption({ chipId: 'effort', value: 'xhigh' });",
  ].join("\n");

  assert.deepEqual(declarativeControlLeaks(clean), {
    imperativeStopSend: 0,
    imperativeRebornSend: 0,
    imperativeInterruptSend: 0,
    imperativeHandoffPrefill: 0,
    imperativeModelEffortPrefill: 0,
  });
});

test("whole-repo single-boundary & cross-language SSOT invariants pass with zero violations", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(scanWholeRepoDeclarativeInvariants(repoRoot), []);
});

test("compareDeclarativeBudget enforces monotonic ratchet (over fails, under requires lowering)", () => {
  const budget = {
    imperativeStopSend: { "dashboard/a.tsx": 1 },
    imperativeRebornSend: {},
    imperativeInterruptSend: {},
    imperativeHandoffPrefill: {},
    imperativeModelEffortPrefill: {},
  };
  const next = {
    imperativeStopSend: { "dashboard/a.tsx": 0, "dashboard/b.tsx": 1 },
    imperativeRebornSend: {},
    imperativeInterruptSend: {},
    imperativeHandoffPrefill: {},
    imperativeModelEffortPrefill: {},
  };

  assert.deepEqual(compareDeclarativeBudget(next, budget), {
    over: [{ shape: "imperativeStopSend", file: "dashboard/b.tsx", found: 1, allowed: 0 }],
    under: [{ shape: "imperativeStopSend", file: "dashboard/a.tsx", found: 0, allowed: 1 }],
  });
});
