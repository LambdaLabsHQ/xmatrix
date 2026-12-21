import assert from "node:assert/strict";
import test from "node:test";
import * as protocol from "@xmatrix/protocol";
import * as inline from "../src/channel-inline-comments.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

test("document work uses only new operational mentions and keeps embedded text out of prompts", async () => {
  const live = [], launches = [], resting = [];
  const instances = ["1", "2"].map(n => ({
    id: "c:" + n, agentName: "codex", channelInstanceId: n, status: "idle", registration: { ownerUserId: "u" },
  }));
  const modules = {
    "@xmatrix/protocol": protocol,
    "./channel-inline-comments": inline,
    "./space-reads": { async getChannel() { return { channel: { instanceRecords: instances } }; } },
    "./channel-messages": { async deliverTargetedAgentWorkMessage(_, work) {
      live.push(work);
      return { delivered: work.instanceId === "c:1" };
    } },
    "./registration-launch-dispatch": {
      async dispatchRegistrationInput(work) { launches.push(work); },
      async wakeRestingInstances(_, work) { resting.push(work); return { woken: [{}] }; },
    },
  };
  const { notifyDocumentCommentAgents } = await loadCommonJsSourceModule(
    new URL("../src/document-comment-delivery.ts", import.meta.url), name => modules[name] ?? {});
  const comment = { id: "thread", version: 4, body: "@codex:1 old", quote: "secret", startBlockId: "b" };
  const notify = input => notifyDocumentCommentAgents({}, {
    channelId: "c", authUser: { id: "u" }, actor: { from: { label: "Reader" }, principal: { kind: "user", id: "u" } },
    comment, window: { chunks: [{ chunkId: "b", sequence: 2 }] }, ...input,
  });
  await notify({ body: "See `@auto` and `@codex:2`." });
  assert.equal(live.length + launches.length, 0);
  await notify({ body: "@codex:2 check" });
  assert.deepEqual(live.map(item => item.instanceId), ["c:2"]);
  assert.equal(resting[0].targetInstanceId, "c:2");
  assert.match(resting[0].prompt, /thread.*block b/);
  assert.match(resting[0].prompt, /secret/);
  await notify({ body: "@auto repo:org/project check" });
  assert.equal(launches.length, 1);
  assert.equal(launches[0].actorUserId, "u");
  await notify({ crystallize: {}, comment: { ...comment, crossSource: true } });
  assert.equal(live[1].instanceId, "c:1");
  assert.doesNotMatch(live[1].body, /secret|old/);
  assert.match(live[1].body, /thread/);
  await notify({ body: "@codex:1 private reply", comment: { ...comment, crossSource: true } });
  assert.equal(live[2].instanceId, "c:1");
  assert.match(live[2].body, /thread/);
  assert.doesNotMatch(live[2].body, /secret|old|private reply/);
  assert.equal(launches.length, 1);
});
