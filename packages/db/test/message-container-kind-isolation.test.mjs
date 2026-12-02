import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

/**
 * Static isolation gate for `data.messages` container_kind separation and
 * Phase 1 zero-read/zero-write guarantees (page:bdc4bf6c, r32).
 *
 * When Phase 3 begins writing page blocks into `data.messages` with
 * `channel_id = page_id` and `container_kind = 'page'`:
 *   1. Every DB reader in `packages/db/src` must either be provably scoped to
 *      an authorized Channel (via `data.channels` JOIN or Channel capability
 *      gate) OR explicitly filter/branch on `container_kind`.
 *   2. Hub-side isolation note (Phase 3 pre-work gate): Hub real-time delivery,
 *      work cursors, `resolveMessageWorkTarget`, and `committedLiveRouting`
 *      also key on `channelId`. Phase 1 does not write page blocks; before
 *      Phase 3 writes any `container_kind = 'page'` row, Hub-side automated
 *      tests MUST enforce that page blocks never enter the message-append live
 *      delivery or Agent-wake paths.
 */

const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
const sourceTsFiles = () => readdirSync(new URL("../src/", import.meta.url))
  .filter((name) => name.endsWith(".ts"))
  .sort();

/**
 * Authorities whose `data.messages` queries are already driven by `data.channels`
 * or an authenticated Channel capability boundary (`page_id` cannot exist in
 * `data.channels`, so Channel history, unread counts, delivery, and #2442 wake
 * target selection cannot observe page blocks).
 */
const channelScopedMessageAuthorities = [
  "agent-quota-retry.ts",
  "agent-registration-launch.ts",
  "channel-catalog.ts",
  "channel-stop-fence.ts",
  "first-message-launch-choice.ts",
  "message-asks.ts",
  "message-attention-wait.ts",
  "message-choice-source.ts",
  "message-control.ts",
  "message-invocation-selections.ts",
  "message-move.ts",
  "message-work-target.ts",
  "norn-programs.ts",
  "page-control.ts",
  "page-conversations.ts",
  "runtime-control.ts",
  "runtime-initial-input.ts",
  "runtime-lifecycle-control.ts",
  "runtime-message-executions.ts",
  "runtime-reborn.ts",
];

/**
 * Cross-channel or lifecycle queries on `data.messages` that do not filter via
 * `data.channels` on every query path and therefore MUST add explicit
 * `container_kind` filtering/branching before Phase 3 writes page blocks:
 *   - account-message-profile-erasure.ts (erasure scan + channel_content_counters)
 *   - content-control.ts (connector retention oldest app-message watermark)
 *   - message-agent-targets.ts (cross-channel invocation target recovery)
 *   - channel-deletion.ts (channel purge must not delete cross-container shared blocks)
 *   - space-control.ts (channel move across Spaces must scope to channel home blocks)
 */
const crossChannelPendingPhase3Authorities = [
  "account-message-profile-erasure.ts",
  "channel-deletion.ts",
  "content-control.ts",
  "message-agent-targets.ts",
  "space-control.ts",
];

/** Full-Space purge deletes every table belonging to the deleted Space. */
const spaceLifecycleAuthorities = [
  "space-deletion.ts",
];

const phase2BlockRevisionAuthorities = new Set([
  "block-revision-control.ts",
  "message-control.ts",
]);

const phase3DormantTables = [
  "data.container_blocks",
  "data.container_revisions",
  "data.container_block_events",
];

test("every PostgreSQL data.messages reader is audited for container_kind isolation", () => {
  const files = sourceTsFiles();
  // Strip block/line comments so JSDoc design notes (e.g. `block-store.ts`) are
  // not mistaken for SQL queries against `data.messages`.
  const stripComments = (text) =>
    text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");
  const readers = files.filter((name) => /\bdata\.messages\b/u.test(stripComments(source(name))));

  const classified = new Set([
    ...channelScopedMessageAuthorities,
    ...crossChannelPendingPhase3Authorities,
    ...spaceLifecycleAuthorities,
  ]);
  assert.equal(
    classified.size,
    channelScopedMessageAuthorities.length +
      crossChannelPendingPhase3Authorities.length +
      spaceLifecycleAuthorities.length,
    "a file must not appear in multiple container_kind isolation lists",
  );

  for (const file of classified) {
    assert.ok(
      readers.includes(file),
      `${file} is listed in container_kind isolation audit but does not reference data.messages`,
    );
  }

  // Any newly added file querying data.messages must either explicitly filter
  // on `container_kind` or be explicitly audited into one of the lists above.
  const unclassified = readers.filter(
    (file) => !classified.has(file) && !/\bcontainer_kind\b/u.test(source(file)),
  );
  assert.deepEqual(
    unclassified,
    [],
    "every new data.messages query must filter on container_kind or be audited for Channel-only isolation",
  );
});

test("Phase 2 block_revisions isolation and Phase 3 dormant tables", () => {
  for (const file of sourceTsFiles()) {
    // Space purge classification registers every space_id-keyed table, and
    // block-store.ts holds only JSDoc/type boundary interfaces.
    if (file === "space-deletion.ts" || file === "block-store.ts") continue;
    const text = source(file);
    if (!phase2BlockRevisionAuthorities.has(file)) {
      assert.equal(
        text.includes("data.block_revisions"),
        false,
        `Phase 2 table data.block_revisions must only be queried by audited block revision authorities, not ${file}`,
      );
    }
    for (const table of phase3DormantTables) {
      assert.equal(
        text.includes(table),
        false,
        `Phase 3 table ${table} must not be queried by ${file} before Phase 3`,
      );
    }
  }
});
