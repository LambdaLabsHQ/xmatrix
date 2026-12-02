import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

const migratedAuthorities = [
  "message-control.ts",
  "message-agent-targets.ts",
  "message-attention-targets.ts",
  // Ask observation/choice uses runtime_new_work; its history projection is
  // called by the authorized runtime reader and rechecks action eligibility.
  "message-asks.ts",
  // Quota choices/readers share the Channel policy; due work rechecks the
  // recorded actor, and final admission holds the same lifecycle lock.
  "agent-quota-retry.ts",
  "runtime-control.ts",
  "space-secret-control.ts",
  "app-control.ts",
  // Commerce claims/delivery and scoped status all use current app_new_work.
  "apple-commerce-control.ts",
  "trace-access-control.ts",
  "cross-space-read-control.ts",
  // A handoff reads its Channel's creator only after message_content_read lets
  // the person read it; support's reads rely on the person's capability.
  "support-handoff-control.ts",
  // A support read resolves a thread to its root only inside the granted Space,
  // and the caller then requires the person's message_content_read.
  "support-handoff-grants.ts",
  "content-control.ts",
  "machine-control.ts",
  "channel-catalog.ts",
  "space-control.ts",
  "user-preferences.ts",
  "channel-stop-fence.ts",
  "page-control.ts",
  "page-conversations.ts",
  // The registration catalog names a registration's running Instances only in
  // Channels the reader may read.
  "agent-registration-control.ts",
  // The visible live-agent list names Channels through
  // channelCapabilityPredicate("catalog_read"), then loads those Instances.
  "channel-agent-presence.ts",
  // A Norn request of a person is theirs while message_content_read lets
  // them read its conversation, and a name finds only people it lets read.
  "norn-programs.ts",
  // Default work-target selection runs inside prepareAppend's authorized
  // channel transaction and uses channelCapabilityPredicate("message_content_read")
  // to scope bare Human @name mentions to Channel readers.
  "message-work-target.ts",
];

const exactOrLifecycleOwnerAuthorities = [
  // Primary DingTalk candidate discovery follows current original-Human inbound
  // authority. Only IDs/version labels are returned; actual effect owners
  // independently enforce source lease and both Humans' Channel capabilities.
  "dingtalk-effect-targets.ts",
  // A Space owner's or admin's connector action policy, after the owner/admin
  // check, joins a Channel only to confirm it belongs to that Space.
  "app-action-policy-control.ts",
  // Candidate discovery is called after the Channel capability gate. This join
  // uses only Channel.space_id to bind model observations to that same Space;
  // it neither returns Channel data nor authorizes an action on the observed Run.
  "agent-registration-run.ts",
  "agent-registration-revocation.ts",
  "channel-transfer.ts",
  // A Space owner's or admin's one-time move to pages reads every Channel of
  // that Space by design, after the owner/admin check; it returns only the plan.
  "page-migration.ts",
  "runtime-lifecycle-control.ts",
  "runtime-message-executions.ts",
  // Space deletion runs after the owner check, or in the purge worker once the
  // Space has no members. It reads Channels only to locate its own Space's rows.
  "space-deletion.ts",
  // Human owner/admin retirement is admitted by Space control. Its cleanup
  // reads only the exact durably retired identity, never an access capability.
  "channel-deletion.ts",
];

test("every PostgreSQL Channel reader is shared-policy backed or an explicit exact boundary", () => {
  const permitted = new Set([
    "channel-capability-policy.ts", ...migratedAuthorities, ...exactOrLifecycleOwnerAuthorities,
  ]);
  const readers = readdirSync(new URL("../src/", import.meta.url))
    .filter((file) => file.endsWith(".ts") && /data\.channels/u.test(source(file)));
  assert.deepEqual(readers.filter((file) => !permitted.has(file)), []);
});
