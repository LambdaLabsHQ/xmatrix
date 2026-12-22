import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

const migratedAuthorities = [
  "message-control.ts",
  "message-control-mutations.ts",
  "message-control-shared.ts",
  // Single-channel history query builder extracted from message-control.ts;
  // enforces `channelCapabilityCte("message_content_read")` and `channelCapabilityPredicate`.
  "message-history-query.ts",
  // Batch tail prefetcher enforces shared `catalogReadChannelPredicateFromContext`
  // (= identical policy to `message_content_read`) per Channel fail-closed.
  "message-batch-tails.ts",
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
  "document-comment-control.ts",
  "page-control.ts",
  "page-control-document.ts",
  // Human open-bundle seed/gate queries enforce channelCapabilityPredicate("message_content_read").
  "page-bundle-batch-read.ts",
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
  // Phase 4 cross-container block placements enforce §2.2 joint permissions
  // using channelCapabilityPredicate alongside home_container_id checks.
  "block-placement-control.ts",
  // M3B Flow sharing enforces channelCapabilityPredicate("message_content_read")
  // for member reads, Space owner/admin checks for publication/guests, and
  // explicit published_at/channel_guests gates for public/guest reader views.
  "channel-sharing-control.ts",
  // Reusable Channel instance discovery enforces channelCapabilityPredicate("runtime_new_work"),
  // Space-scoped registration bindings, membership, caller launch authority, and execution fences.
  "reusable-channel-instance.ts",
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
  // Lazily backfills immutable `public_id` on exact `(space_id, channel_id)` keys
  // already returned by an authorized Channel catalog or Space control reader.
  "public-share-routes.ts",
  // System app-retention expiry (`expireAppAuthoredMessages`, called from
  // `content-control.ts`) joins `data.channels` only to derive `visibilityScopeId`
  // for redaction tombstones of expired app-authored messages in one Space.
  "message-maintenance-sql.ts",
  // Single declarative PG table lifecycle registry consumed by Space/Channel/Page cleanup.
  "table-lifecycle-registry.ts",
];

test("every PostgreSQL Channel reader is shared-policy backed or an explicit exact boundary", () => {
  const permitted = new Set([
    "channel-capability-policy.ts", ...migratedAuthorities, ...exactOrLifecycleOwnerAuthorities,
  ]);
  const readers = readdirSync(new URL("../src/", import.meta.url))
    .filter((file) => file.endsWith(".ts") && /data\.channels/u.test(source(file)));
  assert.deepEqual(readers.filter((file) => !permitted.has(file)), []);
});

const containerBlocksJointAuthorities = [
  "block-placement-control.ts",
];

const containerBlocksHomeOnlyAuthorities = [
  "page-block-storage.ts",
];

const containerBlocksLifecycleOnlyAuthorities = [
  "channel-deletion.ts",
  "space-control.ts",
  "space-deletion.ts",
  "table-lifecycle-registry.ts",
];

test("every PostgreSQL data.container_blocks reader enforces joint or home-scoped access", () => {
  const stripComments = (text) =>
    text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");
  const files = readdirSync(new URL("../src/", import.meta.url))
    .filter((file) => file.endsWith(".ts"))
    .sort();
  const readers = files.filter((file) => /\bdata\.container_blocks\b/u.test(stripComments(source(file))));
  const permitted = new Set([
    ...containerBlocksJointAuthorities,
    ...containerBlocksHomeOnlyAuthorities,
    ...containerBlocksLifecycleOnlyAuthorities,
  ]);
  assert.deepEqual(
    readers.filter((file) => !permitted.has(file)),
    [],
    "every data.container_blocks reader must be audited for §2.2 joint container + home_container_id permission checks",
  );
  for (const file of containerBlocksJointAuthorities) {
    const code = stripComments(source(file));
    assert.match(code, /\bchannelCapabilityPredicate\b/u, `${file} must enforce channelCapabilityPredicate`);
    assert.match(code, /\bhome_container_id\b/u, `${file} must check home_container_id on cross-container reads`);
  }
  for (const file of containerBlocksHomeOnlyAuthorities) {
    const code = stripComments(source(file));
    assert.match(
      code,
      /home_container_id\s*=\s*(?:cb\.)?container_id/u,
      `${file} must scope home-only reads with home_container_id = container_id so external placements cannot leak`,
    );
  }
  for (const file of containerBlocksLifecycleOnlyAuthorities) {
    const code = stripComments(source(file));
    assert.doesNotMatch(
      code,
      /SELECT[\s\S]{0,300}FROM\s+data\.container_blocks\b/iu,
      `${file} is lifecycle cleanup only and must not SELECT block content from data.container_blocks`,
    );
  }
});
