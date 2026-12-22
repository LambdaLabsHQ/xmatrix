import assert from "node:assert/strict";
import test from "node:test";
import {
  parseAgentBlockStreamOpen,
  parseRoutingQuotaProbeResponse,
  routingQuotaObservation,
} from "@xmatrix/protocol";
import { ChannelBlockSession } from "../src/channel-block-session.ts";
import { machineWakePrompt, wakeInstancesAwaitingMachine } from "../src/registration-launch-dispatch.ts";
import { prepareRelayV2MessageRecord } from "../src/relay-v2-message-record.ts";
import { base64UrlEncodeBytes } from "../src/relay-v2-primitives.ts";

test("D5-01: parseAgentBlockStreamOpen validates expectedEntityVersion and ChannelBlockSession enforces it when baseBody is absent", async () => {
  const valid = parseAgentBlockStreamOpen({
    type: "block_stream_open",
    channelId: "ch-1",
    blockId: "blk-1",
    mode: "replace",
    expectedEntityVersion: 3,
    baseBody: "v3 text",
  });
  assert.equal(valid?.expectedEntityVersion, 3);
  assert.equal(valid?.baseBody, "v3 text");

  assert.equal(
    parseAgentBlockStreamOpen({
      type: "block_stream_open",
      channelId: "ch-1",
      blockId: "blk-1",
      mode: "replace",
      expectedEntityVersion: 0,
    }),
    undefined,
  );

  const session = new ChannelBlockSession({
    channelId: "ch-1",
    blockId: "blk-1",
    loadBlock: async () => ({ body: "v3 current", entityVersion: 3, editable: true }),
    commitBlock: async () => ({ entityVersion: 4, body: "merged", committedAt: new Date().toISOString() }),
    broadcast: () => {},
  });
  await session.ensureLoaded({ body: "v3 current", entityVersion: 3, editable: true });

  // Stale expectedEntityVersion WITHOUT baseBody fails closed instead of overwriting v3.
  const rejected = session.openAgentStream({
    ownerId: "inst-1",
    authorLabel: "codex",
    mode: "replace",
    expectedEntityVersion: 2,
    initialText: "stale rewrite",
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "block_stream_version_conflict");

  // Stale expectedEntityVersion WITH baseBody succeeds so 3-way merge runs on close.
  const accepted = session.openAgentStream({
    ownerId: "inst-1",
    authorLabel: "codex",
    mode: "replace",
    expectedEntityVersion: 2,
    baseBody: "v2 prior",
    initialText: "mergeable rewrite",
  });
  assert.equal(accepted.ok, true);
});

test("D5-09: unit-less exhausted credit account (`allowed: false, balance: 0`) parses as observed exhaustion instead of unavailable", () => {
  const exhaustedAccount = {
    allowed: false,
    credits: { balance: 0, unlimited: false },
  };

  const now = Date.parse("2026-12-22T01:00:00.000Z");
  const obs = routingQuotaObservation(
    {
      quotaSource: "provider_api",
      quotaObservedAt: "2026-12-22T00:59:00.000Z",
      quotaAccount: exhaustedAccount,
    },
    now,
  );
  assert.equal(obs?.value, 0);
  assert.equal(obs?.source, "provider");

  const probe = parseRoutingQuotaProbeResponse(
    {
      requestId: "req-1",
      connectionEpoch: 1,
      results: [
        {
          targetId: "registration:codex",
          configurationDigest: "a".repeat(64),
          status: "observed",
          quotaSource: "provider_api",
          quotaObservedAt: "2026-12-22T00:59:00.000Z",
          quotaAccount: exhaustedAccount,
        },
      ],
    },
    {
      requestId: "req-1",
      connectionEpoch: 1,
      targets: [{ targetId: "registration:codex", configurationDigest: "a".repeat(64) }],
      quotaAccount: true,
      accountVerdictOnly: true,
    },
    now,
  );
  assert.equal(probe.results[0]?.status, "observed");
  assert.equal(probe.results[0]?.quotaAccount?.allowed, false);
});

test("D5-14: machineWakePrompt accepts attachment-only & wake-eligible app messages and reconnect clears stranded machine_offline", async () => {
  const makeRow = async (messageId, sequence, senderKind, senderId, body, extra = {}) => {
    const prepared = await prepareRelayV2MessageRecord({
      messageId,
      channelId: "ch-1",
      timelineSequence: sequence,
      senderKind,
      senderId,
      messageKind: "xmatrix.message.text",
      payloadSchemaVersion: 1,
      entityVersion: 1,
      sentAt: "2026-12-22T01:00:00.000Z",
      body,
      ...(extra.metadata ? { residual: { appMetadata: extra.metadata } } : {}),
      senderSnapshot: { identityId: `${senderKind}:${senderId}`, label: senderId },
    });
    return {
      messageId,
      channelId: "ch-1",
      sequence,
      senderKind,
      senderId,
      messageKind: "xmatrix.message.text",
      payloadSchemaVersion: 1,
      payloadBundleBase64: base64UrlEncodeBytes(prepared.payloadBundleBytes),
      sentAt: "2026-12-22T01:00:00.000Z",
      ...(extra.attachments ? { attachments: extra.attachments } : {}),
    };
  };

  const attachmentOnly = await makeRow("m-att", 5, "user", "u1", "", {
    attachments: [{ id: "a1", kind: "image", name: "shot.png", mimeType: "image/png" }],
  });
  assert.deepEqual(machineWakePrompt([attachmentOnly], { instanceId: "ch-1:1" }), {
    messageId: "m-att",
    body: "[1 attachment]",
  });

  const appWebhook = await makeRow("m-gh", 6, "app", "github", "PR #42 merged");
  assert.deepEqual(machineWakePrompt([appWebhook], { instanceId: "ch-1:1" }), {
    messageId: "m-gh",
    body: "PR #42 merged",
  });

  const appContextOnly = await makeRow("m-ctx", 7, "app", "github", "activity trace", {
    metadata: { xmatrixProvenance: "system_fact" },
  });
  assert.equal(machineWakePrompt([appContextOnly], { instanceId: "ch-1:1" }), undefined);

  const cleared = [];
  const count = await wakeInstancesAwaitingMachine(
    {},
    { ownerUserId: "owner", machineId: "machine" },
    {
      shards: [
        {
          database: {
            transaction: async (_ctx, work) =>
              work({
                query: async () => [{ channel_id: "ch-1", instance_id: "ch-1:1" }],
              }),
          },
        },
      ],
      newest: async () => undefined,
      wake: async () => ({ woken: [], refused: [] }),
      clearOffline: async (_db, item) => {
        cleared.push(item);
      },
    },
  );
  assert.equal(count, 1);
  assert.deepEqual(cleared, [{ channelId: "ch-1", instanceId: "ch-1:1" }]);
});
