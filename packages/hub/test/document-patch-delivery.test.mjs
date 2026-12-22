import assert from "node:assert/strict";
import test from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import * as protocol from "@xmatrix/protocol";
import * as channelMessageFrame from "../src/runtime-transport/channel-message-frame.ts";
import { isSubstantiveChannelEdit } from "../src/channel-about-policy.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

test("deliverDocumentPatchBatchSideEffects pushes every edit to existing Agents and launches newly added summons once", async () => {
  const deliveries = [];
  const restingWakes = [];
  const launchCalls = [];
  const documentWorkDispatch = await loadCommonJsSourceModule(
    new URL("../src/document-work-dispatch.ts", import.meta.url),
    (name) => (name === "@xmatrix/core-mbt" ? coreMbt : {}),
  );

  const { deliverDocumentPatchBatchSideEffects } = await loadCommonJsSourceModule(
    new URL("../src/channel-messages.ts", import.meta.url),
    (name) => {
      if (name === "@xmatrix/core-mbt") return coreMbt;
      if (name === "@xmatrix/protocol") return protocol;
      if (name === "./document-work-dispatch") return documentWorkDispatch;
      if (name === "./runtime-transport/channel-message-frame") return channelMessageFrame;
      if (name === "./channel-about-policy") return { isSubstantiveChannelEdit };
      if (name === "./registration-launch-dispatch") {
        return {
          dispatchRegistrationLaunchesAfterMessage: async (input) => {
            launchCalls.push(input);
            return { selectionCount: 1, rejected: [] };
          },
        };
      }
      if (name === "./unified-block-wake") {
        return {
          blockWorkFields: () => ({}),
          wakeRestingAgentsForBlockChange: async (_env, input) => {
            restingWakes.push(input);
            return ["inst-resting"];
          },
        };
      }
      if (name === "./runtime-transport/runtime-principal-delivery") {
        return {
          RUNTIME_CHANNEL_MESSAGE_URL: "https://runtime/channel-message",
          RUNTIME_CHANNEL_OBSERVABLE_EVENT_URL: "https://runtime/observable",
          runtimeJsonRequest: (url, body) => ({ url, body }),
          deliverToAudience: async ({ request, onResponse }) => {
            const built = request({ owner: "u-daniel", human: true, instances: true });
            deliveries.push(built.body);
            if (onResponse) {
              await onResponse(
                { owner: "u-daniel", instances: true },
                Response.json({ agent: { wokenInstanceIds: ["inst-live-1"] } }),
              );
            }
          },
        };
      }
      if (name === "./channel-block-session-sync") {
        return {
          closeLiveChannelBlockSession: async () => undefined,
          notifyLiveChannelDocumentSessionExternalSync: async () => undefined,
          submitLiveChannelBlockExternalEdit: async () => ({ handled: false }),
          syncLiveChannelBlockEdit: async () => undefined,
          syncLiveChannelBlockMeta: async () => undefined,
        };
      }
      if (name === "./block-placements-flag") {
        return { mayBlockPlacementsBeEnabled: () => false };
      }
      if (name === "./block-placement-fanout") {
        return { fanoutBlockUpdatedToNonHomeContainers: async () => undefined };
      }
      if (name === "./channel-about-schedule") {
        return { scheduleChannelAbout: async () => undefined };
      }
      if (name === "./runtime" || name === "./runtime-repository") {
        return { runtimeRepository: () => ({ listBirthplaceInstances: async () => [] }) };
      }
      return {};
    },
  );

  const env = {};
  const principal = { kind: "user", id: "u-daniel" };
  const liveRouting = {
    recipientUserIds: ["u-daniel"],
    recipientNotifications: [],
    instanceOwnerUserIds: ["u-daniel"],
    openQuestionsByInstance: {},
  };

  const deliverEdit = (contentRevision, entityVersion, previousBody, body, editedAt) =>
    deliverDocumentPatchBatchSideEffects(
      env,
      "ch-1",
      {
        contentRevision,
        liveRouting,
        editedMessages: [
          {
            previousBody,
            message: {
              messageId: "m-4",
              channelId: "ch-1",
              sequence: 4,
              entityVersion,
              body,
              editedAt,
              from: { kind: "user", userId: "u-daniel", label: "Daniel" },
            },
          },
        ],
        tombstoneMessages: [],
      },
      principal,
      {},
    );

  // Edit v2: adds prose AND a new @codex summon. Existing live & resting Agents
  // must still receive v2 AND @codex must be launched once.
  const v2Body = "我们早就定过，所有修改都要推送\n\n@codex 你来一起审查";
  const v2 = await deliverEdit(10, 2, "我们早就", v2Body, "2026-12-21T09:40:33Z");

  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].deliveryKind, "update");
  assert.equal(deliveries[0].wakeAllLiveAgents, true, "existing live Agents must receive the edit even when a new summon is added");
  assert.equal(restingWakes.length, 1);
  assert.equal(restingWakes[0].actorUserId, "u-daniel");
  assert.deepEqual(restingWakes[0].plan, { mode: "all" });
  assert.equal(launchCalls.length, 1);
  assert.deepEqual(launchCalls[0].allowedSummonTexts, ["@codex"]);
  assert.equal(launchCalls[0].sourceRevision, 2);
  assert.equal(launchCalls[0].actorUserId, "u-daniel");
  assert.deepEqual(v2.wokenInstanceIds.sort(), ["inst-live-1", "inst-resting"]);
  assert.equal(v2.editPostCommits.length, 1);
  assert.equal(v2.editPostCommits[0].wokenInstanceCount, 2);

  // Edit v3: refines prose beside existing @codex. Existing Agents must receive v3,
  // and @codex must NOT be launched a second time.
  const v3 = await deliverEdit(11, 3, v2Body, "我们早就定过，所有修改都要推送，不允许特殊处理\n\n@codex 你来一起审查", "2026-12-21T09:40:40Z");

  assert.equal(deliveries.length, 2);
  assert.equal(deliveries[1].wakeAllLiveAgents, true, "existing live Agents must receive v3");
  assert.equal(restingWakes.length, 2);
  assert.equal(launchCalls.length, 1, "existing @codex summon must not launch a second time");
  assert.equal(v3.editPostCommits.length, 1);
});

test("postgresPrepareAndCommitDocumentPatchInTx sets launch on newly added summon without suppressing wakeMentionScope", async () => {
  const { postgresPrepareAndCommitDocumentPatchInTx } = await import("../src/postgres-message-authority.ts");
  const recordedBatchInputs = [];

  const initialRecord = await prepareRelayV2MessageRecord({
    messageId: "m-4",
    channelId: "ch-1",
    timelineSequence: 4,
    senderKind: "user",
    senderId: "u-daniel",
    messageKind: "xmatrix.message.text",
    payloadSchemaVersion: 1,
    entityVersion: 1,
    sentAt: "2026-12-21T09:40:01.000Z",
    body: "我们早就",
    senderSnapshot: { kind: "user", userId: "u-daniel", label: "Daniel" },
  });

  const candidate = {
    messageId: "m-4",
    channelId: "ch-1",
    sequence: 4,
    senderKind: "user",
    senderId: "u-daniel",
    messageKind: "xmatrix.message.text",
    entityVersion: 1,
    sentAt: "2026-12-21T09:40:01.000Z",
    payloadBundleBase64: base64UrlEncodeBytes(initialRecord.payloadBundleBytes),
    from: { kind: "user", userId: "u-daniel", label: "Daniel" },
  };

  const fakeMessages = {
    mutationCandidateInTx: async () => candidate,
    applyDocumentPatchBatchInTx: async (_tx, input) => {
      recordedBatchInputs.push(input);
      return {
        channelId: "ch-1",
        spaceId: "sp-1",
        committedAt: "2026-12-21T09:40:33.000Z",
        contentRevision: 10,
        operations: [
          {
            kind: "edit",
            messageId: "m-4",
            channelId: "ch-1",
            sequence: 4,
            entityVersion: 2,
            editedAt: "2026-12-21T09:40:33.000Z",
          },
        ],
      };
    },
  };

  await postgresPrepareAndCommitDocumentPatchInTx(
    {},
    {},
    {
      requestId: "req-1",
      commandId: "cmd-1",
      requestDigest: "a".repeat(64),
      spaceId: "sp-1",
      channelId: "ch-1",
      actor: { kind: "user", id: "u-daniel" },
      messages: fakeMessages,
    },
    {
      channelId: "ch-1",
      principal: { kind: "user", id: "u-daniel" },
      operations: [
        {
          kind: "edit",
          chunkId: "m-4",
          previousBody: "我们早就",
          nextBody: "我们早就定过，所有修改都要推送\n\n@codex 你来一起审查",
        },
      ],
    },
  );

  assert.equal(recordedBatchInputs.length, 1);
  const editOp = recordedBatchInputs[0].operations[0];
  assert.equal(editOp.kind, "edit");
  assert.equal(editOp.launch, true, "newly added @codex summon must mark edit op launch=true for agent_invocation_targets_json");
  assert.equal(editOp.wakeMentionScope, "", "catch-up wakeMentionScope must remain wake-all (not null) when a summon is added");
});
