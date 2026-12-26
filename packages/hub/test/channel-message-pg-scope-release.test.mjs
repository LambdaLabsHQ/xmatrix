import assert from "node:assert/strict";
import test from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import * as protocol from "@xmatrix/protocol";
import * as mbt from "../src/generated/hub_bundle.js";
import * as frames from "../src/runtime-transport/channel-message-frame.ts";
import { isSubstantiveChannelEdit } from "../src/channel-about-policy.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

function createScopeTracker() {
  let active = 0;
  let opened = 0;
  const fanoutActiveCounts = [];
  return {
    get active() { return active; },
    get opened() { return opened; },
    fanoutActiveCounts,
    recordFanout(label) {
      fanoutActiveCounts.push({ label, active });
      assert.equal(active, 0, `${label} ran while ${active} PostgreSQL request scope(s) were still open`);
    },
    async withPostgresMessageRequestScope(_env, operation) {
      active += 1;
      opened += 1;
      try {
        return await operation({ requestScoped: true, database: { placementHints: { getChannelRoute: () => undefined } } });
      } finally {
        active -= 1;
      }
    },
  };
}

test("channel message commands, moves, undos, relay updates, document patch side effects, and app fact upserts close PG request scope before DO fanout", async () => {
  const tracker = createScopeTracker();
  const workDispatch = await loadCommonJsSourceModule(
    new URL("../src/document-work-dispatch.ts", import.meta.url),
    (name) => (name === "@xmatrix/core-mbt" ? coreMbt : {}),
  );

  let nextUpdateAppFactResult = null;
  let nextMutationResult = {};

  const mod = await loadCommonJsSourceModule(
    new URL("../src/channel-messages.ts", import.meta.url),
    (name) => ({
      "#mbt/message_authority": mbt,
      "@xmatrix/core-mbt": coreMbt,
      "@xmatrix/protocol": protocol,
      "@xmatrix/db": { ControlError: Error, MessageAuthorityError: Error, XMATRIX_SYSTEM_AUTHOR_ID: "xmatrix" },
      "./document-work-dispatch": workDispatch,
      "./runtime-transport/channel-message-frame": frames,
      "./channel-about-policy": { isSubstantiveChannelEdit },
      "./channel-about": {
        syncAutomaticNameByFirstMessageEdit: async () => { tracker.recordFanout("syncAutomaticNameByFirstMessageEdit"); },
      },
      "./registration-launch-dispatch": {
        dispatchRegistrationLaunchesAfterMessage: async () => {
          tracker.recordFanout("dispatchRegistrationLaunchesAfterMessage");
          return { selectionCount: 1, rejected: [] };
        },
      },
      "./message-summon-reconcile": { reconcileMessageSummonsAfterEdit: async () => null },
      "./unified-block-wake": {
        blockWorkFields: () => ({}),
        wakeRestingAgentsForBlockChange: async () => {
          tracker.recordFanout("wakeRestingAgentsForBlockChange");
          return [];
        },
      },
      "./runtime-transport/runtime-principal-delivery": {
        RUNTIME_CHANNEL_MESSAGE_URL: "https://runtime/channel-message",
        RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL: "https://runtime/observable",
        runtimeJsonRequest: (url, body) => ({ url, body }),
        deliverToAudience: async () => { tracker.recordFanout("deliverToAudience"); },
      },
      "./channel-block-session-sync": {
        closeLiveChannelBlockSession: async () => { tracker.recordFanout("closeLiveChannelBlockSession"); },
        notifyLiveChannelDocumentSessionExternalSync: async () => { tracker.recordFanout("notifyLiveChannelDocumentSessionExternalSync"); },
        submitLiveChannelBlockExternalEdit: async () => ({ handled: false }),
        syncLiveChannelBlockEdit: async () => { tracker.recordFanout("syncLiveChannelBlockEdit"); },
        syncLiveChannelBlockMeta: async () => { tracker.recordFanout("syncLiveChannelBlockMeta"); },
      },
      "./channel-live-judgment": {
        publishDocumentCommentsChanged: async () => { tracker.recordFanout("publishDocumentCommentsChanged"); },
      },
      "./block-placements-flag": { mayBlockPlacementsBeEnabled: () => false },
      "./block-placement-fanout": { fanoutBlockUpdatedToNonHomeContainers: async () => undefined },
      "./channel-about-schedule": {
        scheduleChannelAbout: async () => { tracker.recordFanout("scheduleChannelAbout"); },
      },
      "./billing-notice": { postBillingNotice: async () => undefined },
      "./connectors/result-retention": { armAppResultRetention: async () => undefined },
      "./message-sender-presentation": {
        productMessageSenderPresentation: () => ({ kind: "app", appAuthorId: "github", label: "GitHub" }),
      },
      "./runtime-repository": { runtimeRepository: () => ({ listBirthplaceInstances: async () => [] }) },
      "./server-error-diagnostic": { captureServerErrorDiagnostic: () => undefined },
      "./postgres-message-authority": {
        withPostgresMessageRequestScope: tracker.withPostgresMessageRequestScope,
        postgresMessageMutation: async () => nextMutationResult,
        postgresMessageLiveAudience: async () => {
          assert.equal(tracker.active, 1, "postgresMessageLiveAudience must run inside an active request scope");
          return { recipientUserIds: ["u-1"], instanceOwnerUserIds: ["u-1"] };
        },
        postgresMessageLiveAgentPresence: async () => {
          assert.equal(tracker.active, 1, "postgresMessageLiveAgentPresence must run inside an active request scope");
          return { recipientUserIds: ["u-1"], memberPresence: {}, instanceRecords: [] };
        },
        postgresMessageLiveRecipientUserIds: async () => {
          assert.equal(tracker.active, 1, "postgresMessageLiveRecipientUserIds must run inside an active request scope");
          return ["u-1"];
        },
        postgresMessageMove: async () => ({
          contentRevision: 5,
          movedMessage: { messageId: "m-1", channelId: "ch-1", sequence: 1, entityVersion: 2, body: "moved" },
          movedChildren: [],
        }),
        postgresBlockUndo: async () => ({
          contentRevision: 6,
          restoredMessage: { messageId: "m-1", channelId: "ch-1", sequence: 1, entityVersion: 3, body: "restored" },
        }),
        postgresMessageUpdateWorkActivity: async () => ({
          contentRevision: 7,
          editedMessage: { messageId: "m-act", channelId: "ch-1", sequence: 2, entityVersion: 2, body: "activity" },
        }),
        postgresMessageUpdateSystemNotice: async () => ({
          contentRevision: 8,
          editedMessage: { messageId: "m-sys", channelId: "ch-1", sequence: 3, entityVersion: 2, body: "notice" },
        }),
        postgresMessageUpdateAppFact: async () => nextUpdateAppFactResult,
        postgresMessageRoute: async () => ({ spaceId: "sp-1", shardId: "shard-0", placementEpoch: 1 }),
        postgresMessageAppend: async () => ({
          messageId: "app:github:pr:1", channelId: "ch-1", sequence: 4, entityVersion: 1,
          sentAt: "2026-12-26T18:00:00Z", senderSnapshot: { kind: "app", identityId: "github" },
        }),
        staleChannelRoute: () => false,
        evictCachedMessageRoute: () => undefined,
      },
    }[name] ?? {}),
  );

  // 1. channelMessageCommand (edit-message)
  nextMutationResult = {
    contentRevision: 2,
    previousBody: "old text",
    editedMessage: {
      messageId: "m-1", channelId: "ch-1", sequence: 1, entityVersion: 2, body: "new text @codex",
      editedAt: "2026-12-26T18:00:00Z", from: { kind: "user", userId: "u-1", label: "Daniel" },
    },
    editRouting: { surface: "channel_edit", actorKind: "user", body: "new text @codex", hasExact: true, hasBroadcast: false },
    movedComments: true,
  };
  await mod.channelMessageCommand({}, "ch-1", "edit-message", {
    messageId: "m-1", body: "new text @codex", principal: { kind: "user", id: "u-1" },
  });

  // 2. channelMessageCommand (delete-message)
  nextMutationResult = {
    contentRevision: 3,
    committedAt: "2026-12-26T18:00:01Z",
    tombstoneMessage: { messageId: "m-2", channelId: "ch-1", sequence: 2, entityVersion: 2, deletedAt: "2026-12-26T18:00:01Z" },
  };
  await mod.channelMessageCommand({}, "ch-1", "delete-message", {
    messageId: "m-2", principal: { kind: "user", id: "u-1" },
  });

  // 3. deliverDocumentPatchBatchSideEffects (no precomputed routing / no caller scope)
  await mod.deliverDocumentPatchBatchSideEffects({}, "ch-1", {
    contentRevision: 4,
    editedMessages: [{
      previousBody: "a",
      message: {
        messageId: "m-3", channelId: "ch-1", sequence: 3, entityVersion: 2, body: "b",
        editedAt: "2026-12-26T18:00:02Z", from: { kind: "user", userId: "u-1", label: "Daniel" },
      },
    }],
    tombstoneMessages: [],
  }, { kind: "user", id: "u-1" });

  // 4. channelMessageMove & channelBlockUndo
  await mod.channelMessageMove({}, "ch-1", "move-message", { messageId: "m-1" });
  await mod.channelBlockUndo({}, "ch-1", { messageId: "m-1" });

  // 5. updateChannelWorkActivity & updateChannelSystemNotice
  await mod.updateChannelWorkActivity({}, "ch-1", { messageId: "m-act", body: "activity" });
  await mod.updateChannelSystemNotice({}, "ch-1", { messageId: "m-sys", body: "notice" });

  // 6. upsertChannelAppFact (update path)
  nextUpdateAppFactResult = {
    unchanged: false,
    outcome: { body: "pr updated", appMetadata: {}, terminal: true },
    receipt: { contentRevision: 9, entityVersion: 2 },
    editedMessage: { messageId: "app:github:pr:1", channelId: "ch-1", sequence: 4, entityVersion: 2, body: "pr updated" },
  };
  await mod.upsertChannelAppFact({}, {
    commandId: "cmd-upd", channelId: "ch-1", messageId: "app:github:pr:1",
    principal: { kind: "user", id: "u-1" },
    merge: () => ({ body: "pr updated", appMetadata: {}, terminal: true }),
  });

  // 7. upsertChannelAppFact (append path)
  nextUpdateAppFactResult = null;
  await mod.upsertChannelAppFact({}, {
    commandId: "cmd-app", channelId: "ch-1", messageId: "app:github:pr:1",
    principal: { kind: "user", id: "u-1" },
    merge: () => ({ body: "pr created", appMetadata: {}, terminal: false }),
  });

  assert.equal(tracker.active, 0);
  assert.ok(tracker.opened >= 8, `expected short-lived scopes to open and close, got ${tracker.opened}`);
  const fanoutLabels = new Set(tracker.fanoutActiveCounts.map((entry) => entry.label));
  for (const required of [
    "deliverToAudience",
    "notifyLiveChannelDocumentSessionExternalSync",
    "syncLiveChannelBlockEdit",
    "closeLiveChannelBlockSession",
    "wakeRestingAgentsForBlockChange",
    "scheduleChannelAbout",
  ]) {
    assert.ok(fanoutLabels.has(required), `expected ${required} to be exercised and verified outside PG scope`);
  }
});

test("deliverPageEditToLinkedAgents closes PG request scope before DO delivery and resting wakes", async () => {
  const tracker = createScopeTracker();
  const workDispatch = await loadCommonJsSourceModule(
    new URL("../src/document-work-dispatch.ts", import.meta.url),
    (name) => (name === "@xmatrix/core-mbt" ? coreMbt : {}),
  );
  const mod = await loadCommonJsSourceModule(
    new URL("../src/page-change-delivery.ts", import.meta.url),
    (name) => ({
      "@xmatrix/core-mbt": coreMbt,
      "@xmatrix/protocol": protocol,
      "@xmatrix/db": {
        PostgresPageRepository: class {
          async links() { return { links: [{ conversationId: "ch-1", resolvedAt: null }] }; }
        },
      },
      "./document-work-dispatch": workDispatch,
      "./runtime-transport/channel-message-frame": frames,
      "./channel-messages": {
        addedSummonTexts: frames.addedSummonTexts,
        selectRestingWakePlanFromScope: () => ({ mode: "all_eligible" }),
        deliverChannelMessage: async () => {
          tracker.recordFanout("pageEdit.deliverChannelMessage");
          return { interruptedInstances: [], wokenInstanceIds: ["ch-1:1"] };
        },
      },
      "./unified-block-wake": {
        wakeRestingAgentsForBlockChange: async () => {
          tracker.recordFanout("pageEdit.wakeRestingAgentsForBlockChange");
          return ["ch-1:2"];
        },
      },
      "./postgres-message-authority": {
        withPostgresMessageRequestScope: tracker.withPostgresMessageRequestScope,
        postgresMessageHistory: async () => ({ messages: [] }),
        postgresMessageLiveAgentPresence: async () => {
          assert.equal(tracker.active, 1);
          return {
            recipientUserIds: ["u-1"],
            memberPresence: {},
            instanceRecords: [
              { id: "ch-1:1", status: "online", agentName: "codex", channelInstanceId: "1" },
              { id: "ch-1:2", status: "offline", rest: "sleeping", agentName: "claude", channelInstanceId: "2" },
            ],
          };
        },
        postgresMessageLiveAudience: async () => {
          assert.equal(tracker.active, 1);
          return { recipientUserIds: ["u-1"], instanceOwnerUserIds: ["u-1"] };
        },
      },
      "./postgres-authority-fleet": { createPostgresAuthorityDatabase: () => ({}) },
      "./page-blocks-flag": { pageRepositoryOptions: () => ({}) },
      "./product-message-append": { dispatchProductMessageAppend: async () => Response.json({ ok: true }) },
      "./product-message-post-commit": { dispatchProductMessagePostCommit: async () => undefined },
      "./space-reads": { getChannel: async () => null },
    }[name] ?? {}),
  );

  const res = await mod.deliverPageEditToLinkedAgents({}, {
    spaceId: "sp-1", pageId: "pg-1", pageTitle: "Ops", revision: 2,
    previousBody: "before", nextBody: "after @all", updatedAt: "2026-12-26T18:00:00Z",
    principal: { kind: "user", id: "u-1", label: "Daniel" },
  });
  assert.equal(tracker.active, 0);
  assert.equal(tracker.opened, 1);
  assert.equal(res.notifiedConversations, 1);
  assert.ok(tracker.fanoutActiveCounts.some((e) => e.label === "pageEdit.deliverChannelMessage"));
  assert.ok(tracker.fanoutActiveCounts.some((e) => e.label === "pageEdit.wakeRestingAgentsForBlockChange"));
});
