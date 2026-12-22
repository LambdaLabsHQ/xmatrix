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
  "document-comment-control.ts",
  "first-message-launch-choice.ts",
  "message-asks.ts",
  "message-attention-wait.ts",
  "message-batch-tails.ts",
  "message-choice-source.ts",
  "message-control.ts",
  "message-control-mutations.ts",
  "message-control-shared.ts",
  "message-document-patch.ts",
  "message-edited-since.ts",
  "message-history-query.ts",
  "message-invocation-selections.ts",
  "message-move.ts",
  "norn-programs.ts",
  "page-bundle-batch-read.ts",
  "page-control-document.ts",
  "page-conversations.ts",
  "registration-reborn.ts",
  "runtime-control.ts",
  "runtime-initial-input.ts",
  "runtime-lifecycle-control.ts",
  "runtime-message-executions.ts",
  "runtime-reborn.ts",
];

/**
 * Cross-channel or lifecycle authorities on `data.messages` that explicitly
 * filter or branch on `container_kind` (and `home_container_id` on Channel
 * delete/move so shared or page blocks are never purged or transferred).
 */
const containerKindFilteredAuthorities = [
  "account-message-profile-erasure.ts",
  "block-placement-control.ts",
  "content-control.ts",
  "message-agent-targets.ts",
  "message-comment-reanchor.ts",
  "page-block-storage.ts",
  "space-control.ts",
  "table-lifecycle-registry.ts",
];

/** Full-Space/Channel purge executes steps from the declarative lifecycle registry. */
const spaceLifecycleAuthorities = [
  "channel-deletion.ts",
];

const blockRevisionAuthorities = new Set([
  "account-message-profile-erasure.ts",
  "block-placement-control.ts",
  "block-revision-control.ts",
  "channel-deletion.ts",
  "message-control.ts",
  "page-block-storage.ts",
  "space-control.ts",
]);

const containerBlockAuthorities = new Set([
  "block-placement-control.ts",
  "channel-deletion.ts",
  "page-block-storage.ts",
  "space-control.ts",
]);

const containerRevisionAuthorities = new Set([
  "channel-deletion.ts",
  "page-block-storage.ts",
  "space-control.ts",
]);

const containerBlockEventAuthorities = new Set([
  "block-placement-control.ts",
  "channel-deletion.ts",
  "page-block-storage.ts",
  "page-control.ts",
  "space-control.ts",
]);

test("every PostgreSQL data.messages reader is audited for container_kind isolation", () => {
  const files = sourceTsFiles();
  // Strip block/line comments so JSDoc design notes (e.g. `block-store.ts`) are
  // not mistaken for SQL queries against `data.messages`.
  const stripComments = (text) =>
    text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");
  const readers = files.filter((name) => /\bdata\.messages\b/u.test(stripComments(source(name))));

  const classified = new Set([
    ...channelScopedMessageAuthorities,
    ...containerKindFilteredAuthorities,
    ...spaceLifecycleAuthorities,
  ]);
  assert.equal(
    classified.size,
    channelScopedMessageAuthorities.length +
      containerKindFilteredAuthorities.length +
      spaceLifecycleAuthorities.length,
    "a file must not appear in multiple container_kind isolation lists",
  );

  for (const file of classified) {
    assert.ok(
      readers.includes(file),
      `${file} is listed in container_kind isolation audit but does not reference data.messages`,
    );
  }

  for (const file of containerKindFilteredAuthorities) {
    assert.match(
      stripComments(source(file)),
      /\bcontainer_kind\b/u,
      `${file} must explicitly filter or branch on container_kind`,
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

test("Phase 2/3/4 unified block storage table isolation", () => {
  for (const file of sourceTsFiles()) {
    // Space/Channel lifecycle registry classifies every owned table, and
    // block-store.ts holds only JSDoc/type boundary interfaces.
    if (file === "space-deletion.ts" || file === "table-lifecycle-registry.ts" || file === "block-store.ts") continue;
    const text = source(file);
    if (!blockRevisionAuthorities.has(file)) {
      assert.equal(
        text.includes("data.block_revisions"),
        false,
        `data.block_revisions must only be queried by audited block revision authorities, not ${file}`,
      );
    }
    if (!containerBlockAuthorities.has(file)) {
      assert.equal(
        text.includes("data.container_blocks"),
        false,
        `data.container_blocks must only be queried by audited container block authorities, not ${file}`,
      );
    }
    if (!containerRevisionAuthorities.has(file)) {
      assert.equal(
        text.includes("data.container_revisions"),
        false,
        `data.container_revisions must only be queried by audited container revision authorities, not ${file}`,
      );
    }
    if (!containerBlockEventAuthorities.has(file)) {
      assert.equal(
        text.includes("data.container_block_events"),
        false,
        `data.container_block_events must only be queried by audited container block event authorities, not ${file}`,
      );
    }
  }
});
