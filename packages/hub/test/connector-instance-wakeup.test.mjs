import assert from "node:assert/strict";
import { test } from "node:test";
import * as coreMbt from "@xmatrix/core-mbt";
import * as protocol from "@xmatrix/protocol";
import * as deploymentOrigins from "../src/deployment-origins.ts";
import * as connectorDelivery from "../src/connector-message-delivery.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

// The append boundary must connect an authorized App commit to the wake
// authority; classifier and SQL tests cannot catch a missing orchestration call.
test("committed Connector messages wake their recipients, without interpreting provider commands", async () => {
  const wakes = [], deliveries = [], aboutSchedules = [];
  let rejected = false;
  const blockWake = await loadCommonJsSourceModule(new URL("../src/unified-block-wake.ts", import.meta.url),
    () => ({ wakeRestingInstances: async (_env, input) => { wakes.push(input); } }));
  const append = await loadCommonJsSourceModule(new URL("../src/product-message-append.ts", import.meta.url), name => ({
    "@xmatrix/protocol": protocol,
    "./channel-about-schedule": { scheduleChannelAbout: async (_env, input) => { aboutSchedules.push(input); } },
    "./connector-message-delivery": connectorDelivery,
    "./message-sender-presentation": { productMessageSenderPresentation: snapshot => snapshot },
    "./unified-block-wake": blockWake,
    "./channel-messages": {
      appendChannelMessage: async (_env, _channel, command) => ({ sequence: 7,
        senderSnapshot: { kind: command.appAuthorId ? "app" : "system", identityId: command.appAuthorId } }),
      channelMessageResult: async run => rejected ? { ok: false, response: new Response(null, { status: 403 }) }
        : { ok: true, payload: await run() },
      committedLiveRouting: () => ({}),
      publishChannelLiveDelivery: async (_env, _wait, _channel, payload) => { deliveries.push(payload); },
    },
  })[name]);
  const command = { commandId: "receipt", messageId: "receipt", appAuthorId: "github", body: "@auto /stop all",
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixConnectorRequesterInstanceId: "instance" } } };
  await append.dispatchProductMessageAppend({}, "channel", command);
  assert.deepEqual(wakes, [{ commandId: "block-wake:v1:receipt:instance", sourceEntityVersion: 1, channelId: "channel", sourceMessageId: "receipt",
    prompt: command.body, targetInstanceId: "instance" }]);
  await append.dispatchProductMessageAppend({}, "channel", { ...command, messageId: "event", residual: {} });
  assert.equal(wakes[1].targetInstanceId, undefined, "subscribed events wake existing Channel Instances");
  assert.equal(wakes[1].sourceMessageId, "event");
  for (const change of [{ residual: { appMetadata: { xmatrixProvenance: "system_fact" } } }, { appAuthorId: undefined }]) {
    await append.dispatchProductMessageAppend({}, "channel", { ...command, ...change });
  }
  assert.equal(wakes.length, 2, "Human receipts and system notices wake nobody");
  rejected = true;
  assert.equal((await append.dispatchProductMessageAppend({}, "channel", command)).status, 403);
  assert.equal(wakes.length, 2, "a rejected append cannot wake an Instance");
  assert.equal(deliveries.length, 4);
  assert.equal(aboutSchedules.length, 4, "each committed non-system-notice product append schedules Channel About");
});

function loadPostCommitModule(overrides) {
  return loadCommonJsSourceModule(new URL("../src/product-message-post-commit.ts", import.meta.url), (name) => {
    if (name === "@xmatrix/core-mbt") return coreMbt;
    if (name === "@xmatrix/protocol") return protocol;
    if (name === "./deployment-origins") return deploymentOrigins;
    return overrides(name);
  });
}

// Stable Agent id and exact Instance id differ: using the former strands every
// targeted receipt and also gives identity-dependent connector actions no caller.
test("post-commit Connector dispatch uses the authenticated Instance rather than its Agent id", async () => {
  const commands = [];
  const postCommit = await loadPostCommitModule((name) => {
    if (name === "./connectors/registry") return { connectorForCommand: () => ({ id: "gmail",
      commands: { run: async input => { commands.push(input); } } }) };
    if (name === "./registration-launch-dispatch") return { wakeRestingInstances: async () => ({}) };
    return {};
  });
  await postCommit.dispatchProductMessagePostCommit({ env: {}, channelId: "channel", messageId: "command",
    body: "@gmail:read:id", senderKind: "agent", senderId: "registration", senderInstanceId: "instance", actorUserId: "owner" });
  assert.equal(commands.length, 1);
  assert.equal(commands[0].senderId, "instance");
  assert.equal(commands[0].actorUserId, "owner");
});

// Retired imperative control commands return the declarative refusal notice to the sender without executing.
test("post-commit returns retired control refusal notices to the sender without executing imperative commands", async () => {
  const notices = [];
  const postCommit = await loadPostCommitModule((name) => {
    if (name === "./product-agent-mention-authority-adapter") return {
      dispatchProductAgentSystemNotice: async (input) => { notices.push(input.body); } };
    if (name === "./registration-launch-dispatch") return { wakeRestingInstances: async () => ({}),
      dispatchRegistrationLaunchesAfterMessage: async () => false };
    if (name === "./postgres-observability") return { recordAgentLaunchStage: () => {} };
    if (name === "./connectors/registry") return { connectorForCommand: () => undefined };
    if (name === "./server-error-diagnostic") return { captureServerErrorDiagnostic: () => ({ diagnosticId: "diag_test", causes: [] }) };
    return {};
  });
  const send = body => postCommit.dispatchProductMessagePostCommit({ env: {}, channelId: "channel",
    messageId: "command", body, senderKind: "agent", senderId: "registration", actorUserId: "owner" });
  assert.deepEqual((await send("@deepseek:45789d7f:1:stop")).refusals, [protocol.RETIRED_AGENT_CONTROL_NOTICE]);
  assert.deepEqual((await send("@deepseek:45789d7f:3:reborn")).refusals, [protocol.RETIRED_AGENT_CONTROL_NOTICE]);
  assert.equal(notices.length, 2);
  assert.deepEqual((await send("plain text")).refusals, []);
});

test("the all_live work stamp reaches sleeping peers even when a live peer exists", async () => {
  const wakes = [];
  const postCommit = await loadPostCommitModule(name => {
    if (name === "./registration-launch-dispatch") return {
      wakeRestingInstances: async (_env, input) => { wakes.push(input); },
      dispatchRegistrationLaunchesAfterMessage: async () => false,
    };
    if (name === "./connectors/registry") return { connectorForCommand: () => undefined };
    if (name === "./postgres-observability") return { recordAgentLaunchStage: () => {} };
    return {};
  });
  for (const mode of ["all_live", "none"]) {
    await postCommit.dispatchProductMessagePostCommit({ env: {}, channelId: "channel",
      messageId: mode, body: "review this change", senderKind: "agent", senderId: "registration",
      actorUserId: "owner", workTarget: { mode, targetInstanceId: null } });
  }
  assert.deepEqual(wakes.map(wake => [wake.sourceMessageId, wake.targetInstanceId]), [["all_live", undefined]]);
});
