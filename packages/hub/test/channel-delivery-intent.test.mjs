import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { renderAgentTurnMessage } from "../src/agent-turn-message.ts";
import { connectorMessageWakeTarget } from "../src/connector-message-delivery.ts";
import { serializedAgentsFromPresence } from "../src/live-agent-instance-read.ts";
import { agentTurnFailureAppendCommand } from "../src/runtime-transport/agent-turn-failure-notice.ts";
import {
  channelAgentPresenceDeliveryBody, channelInstanceRecordBatches,
  parseChannelAgentPresenceDelivery, readChannelAgentPresenceDelivery,
} from "../src/runtime-transport/channel-agent-presence-delivery.ts";
import { parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import {
  agentChannelMessageDeliveryIntent, agentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt, channelMessage, channelMessageDeliveryIntent,
} from "../src/runtime-transport/channel-message-frame.ts";
import { humanChannelDeliveryFrame } from "../src/runtime-transport/human-port.ts";

const declaredFields = (src, decl) => {
  const start = src.indexOf(decl);
  assert.ok(start >= 0, decl);
  const open = src.indexOf("{", start);
  return src.slice(open, src.indexOf("\n}", open)).split("\n").map((l) => l.trim()).filter((l) => /^[A-Za-z][A-Za-z0-9]*\??:/u.test(l)).map((l) => l.split(/\??:/u)[0]);
};

const BASE = { channelId: "ch-1", messageId: "msg-1", sequence: 4, from: { kind: "user", label: "Yiming", userId: "user-1", email: "y@e.com" }, body: "hello", sentAt: "2026-08-05T00:00:00.000Z" };
const framed = (overrides) => channelMessage({ ...BASE, ...overrides });

test("channel delivery intent, interrupt, and steer rules across mentions, provenance, controls, summons, and reuse", () => {
  const codex2 = { agentName: "codex", agentId: "agent:owner:second", channelInstanceId: "2" };
  const codexPeer = { ...codex2, agentId: "agent:owner:first" };
  const schedExact = framed({ body: "@agent:owner:second:2 inspect", metadata: { xmatrixProvenance: "scheduled_automation" } });
  assert.deepEqual([agentChannelMessageDeliveryIntent(schedExact, codex2), agentChannelMessageDeliveryIntent(schedExact, codexPeer)], ["work", "context"]);
  const agentExact = framed({ body: "@agent:owner:second:2 inspect", from: { kind: "agent", agentId: "caller", label: "caller" } });
  assert.deepEqual([agentChannelMessageRequestsInterrupt(agentExact, codex2), agentChannelMessageRequestsInterrupt(agentExact, codexPeer)], [true, false]);

  for (const body of ["`@codex:2`", "> @codex:2", "```\n@codex:2\n```", "[@codex:2](https://example.test)"]) {
    assert.equal(agentChannelMessageDeliveryIntent(framed({ body, metadata: { xmatrixProvenance: "scheduled_automation" } }), codex2), "context", body);
    assert.equal(agentChannelMessageMaySteer(framed({ body }), codex2), true, body);
  }

  // Exact name:N disambiguates shared-name peers for both human and agent senders.
  const ag2 = { agentName: "antigravity", agentId: "agent:laptop", instanceId: "ch-1:2", channelInstanceId: "2" };
  const ag1 = { agentName: "antigravity", agentId: "agent:server", instanceId: "ch-1:1", channelInstanceId: "1" };
  for (const from of [BASE.from, { kind: "agent", identityId: "agent:claude", label: "claude:3" }]) {
    const m = framed({ from, body: "Done.\n\n@antigravity:2 check" });
    assert.deepEqual([agentChannelMessageDeliveryIntent(m, ag2), agentChannelMessageRequestsInterrupt(m, ag2), agentChannelMessageDeliveryIntent(m, ag1), agentChannelMessageRequestsInterrupt(m, ag1)], ["work", true, "context", false]);
  }

  // System facts, settings answers, activities, thread roots, and scheduled automations.
  const sysFact = framed({ messageId: "system:m:1", body: "Notice", metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true } });
  assert.equal(channelMessageDeliveryIntent(sysFact), "context");
  assert.equal(channelMessageDeliveryIntent(framed({ messageId: "system:m:1", body: "Not a fact" })), "work");
  assert.equal(channelMessageDeliveryIntent(framed({ messageId: "thread-root:abc", metadata: { appMentions: ["codex"] } })), "context");
  assert.equal(channelMessageDeliveryIntent(framed({ body: "✓ step", metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "plan", completed: [], steps: [] } } })), "context");

  const ans = (metadata, from = { kind: "system", label: "xMatrix", userId: "", email: "" }) => framed({ from, messageId: "settings-ready:a", body: "Ready", metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, ...metadata } });
  const asker = { agentName: "claude", instanceId: "ch-1:1" }, peer = { agentName: "claude", instanceId: "ch-1:2" };
  assert.deepEqual([
    agentChannelMessageDeliveryIntent(ans({ xmatrixRequesterInstanceId: "ch-1:1" }), asker),
    agentChannelMessageDeliveryIntent(ans({ xmatrixRequesterInstanceId: "ch-1:1" }), peer),
    agentChannelMessageDeliveryIntent(ans({}), asker),
    agentChannelMessageDeliveryIntent(ans({ xmatrixRequesterInstanceId: "ch-1:1" }, BASE.from), asker),
  ], ["work", "context", "context", "context"]);

  const sched = framed({ body: "@codex:2 inspect", metadata: { xmatrixProvenance: "scheduled_automation" } });
  assert.deepEqual([
    agentChannelMessageDeliveryIntent(sched, { agentName: "codex", channelInstanceId: "2" }),
    agentChannelMessageDeliveryIntent(sched, { agentName: "codex", channelInstanceId: "1" }),
    agentChannelMessageDeliveryIntent(framed({ body: "@codex:once:o/r run", metadata: { xmatrixProvenance: "scheduled_automation" } }), { agentName: "codex", channelInstanceId: "1" }),
    agentChannelMessageDeliveryIntent(framed({ body: "Summarize", metadata: { xmatrixProvenance: "scheduled_automation" } }), { agentName: "codex", channelInstanceId: "1" }),
  ], ["work", "context", "context", "context"]);

  // Controls, summons, reuse summons, mixed mentions, steering, and app activity vs event.
  const claude1 = { agentName: "claude", agentId: "agent:owner:claude", channelInstanceId: "1" };
  for (const body of ["@codex:1:stop", "/kill all", "@claude:1:handoff:@auto", "@claude:1:reborn", "@auto harness:claude test", "@antigravity? inspect", "@antigravity reuse:idle inspect", "@antigravity reuse:any steer", "@auto? inspect"]) {
    const m = framed({ body });
    assert.deepEqual([agentChannelMessageDeliveryIntent(m, claude1), agentChannelMessageRequestsInterrupt(m, claude1)], ["context", false], body);
  }
  assert.equal(agentChannelMessageDeliveryIntent(framed({ body: "`@auto harness:claude`" }), claude1), "work");
  assert.deepEqual([
    agentChannelMessageDeliveryIntent(framed({ body: "Need @antigravity @antigravity:1" }), ag1),
    agentChannelMessageMaySteer(framed({ body: "Need @antigravity @antigravity:1" }), ag1),
    agentChannelMessageDeliveryIntent(framed({ body: "Need @antigravity @antigravity:1" }), ag2),
    agentChannelMessageDeliveryIntent(framed({ body: "@antigravity? @all sync" }), ag2),
    agentChannelMessageDeliveryIntent(framed({ body: "@antigravity @antigravity:1:reborn" }), ag1),
  ], ["work", false, "context", "work", "context"]);

  // Human & Agent sender parity + steer vs cancel + workTarget override.
  const analyst = { agentName: "Analyst", agentId: "agent:analyst", instanceId: "ch-1:2", channelInstanceId: "2" };
  const agentFrom = { kind: "agent", identityId: "agent:critic", userId: "user-1", label: "Critic", email: "c@e.test" };
  for (const body of ["Ready", "@Analyst:2 revise", "@Analyst:3 revise", "@Analyst look", "@all heads up", "/kill all"]) {
    const v = (from) => { const m = framed({ from, body }); return [agentChannelMessageDeliveryIntent(m, analyst), agentChannelMessageRequestsInterrupt(m, analyst), agentChannelMessageMaySteer(m, analyst)]; };
    assert.deepEqual(v(agentFrom), v(BASE.from), body);
  }
  assert.equal(agentChannelMessageMaySteer(framed({ from: agentFrom, body: "Ready" }), analyst), true);
  assert.equal(agentChannelMessageMaySteer(framed({ from: agentFrom, body: "@Analyst:2 revise" }), analyst), false);
  assert.equal(agentChannelMessageDeliveryIntent(framed({ from: agentFrom, body: "@daniel review", metadata: { xmatrixWorkTargetInstanceId: "none" } }), analyst), "context");
  assert.equal(agentChannelMessageDeliveryIntent(framed({ from: agentFrom, body: "Ready", metadata: { xmatrixWorkTargetInstanceId: "all_live" } }), analyst), "work");
  for (const body of ["不是", "`@claude` is CLI"]) assert.equal(agentChannelMessageMaySteer(framed({ body }), claude1), true);
  for (const body of ["@claude stop", "@claude:1 now", "@claude:2 take", "@all heads up"]) assert.equal(agentChannelMessageMaySteer(framed({ body }), claude1), false);

  // App activity vs event + stripped raw annotations.
  const gh = { kind: "app", label: "GitHub", appId: "github" };
  const follow = framed({ from: gh, messageId: "app:gh:f", body: "Following", metadata: { xmatrixProvenance: "activity" } });
  const ci = framed({ from: gh, messageId: "app:gh:ci", body: "CI failed", metadata: {} });
  assert.deepEqual([connectorMessageWakeTarget(follow), agentChannelMessageDeliveryIntent(follow, asker), connectorMessageWakeTarget(ci), agentChannelMessageDeliveryIntent(ci, asker)], [false, "context", {}, "work"]);
  const stripped = framed({ annotations: [{ namespace: "xmatrix.superseded", authorUserId: "system:xmatrix", payload: { supersededBy: "m9" } }] });
  assert.deepEqual([stripped.supersededBy, stripped.annotations], [undefined, undefined]);

  // Open question card settlement hint rendered strictly for human replies to the asker.
  const openQ = { "ch-1:1": [{ requestRef: "r1234abcd", text: "Option A or B?" }] };
  const parsedQ = parseAgentChannelLiveDelivery({ channelId: "ch-1", messageId: "mh", sequence: 12, body: "Use A", from: { kind: "user", userId: "u-d", label: "Daniel" }, sentAt: "2026-12-04T00:35:00.000Z", openQuestionsByInstance: openQ });
  assert.deepEqual(parsedQ?.openQuestionsByInstance, openQ);
  const humanMsg = framed({ messageId: "mh", from: { kind: "user", userId: "u-d", label: "Daniel" }, body: "Use A" });
  assert.match(renderAgentTurnMessage(humanMsg, { instanceId: "ch-1:1", openQuestionsForSender: parsedQ.openQuestionsByInstance["ch-1:1"] }, "2026-12-04T00:35:01.000Z"), /Open question card\(s\) you asked Daniel: r1234abcd[\s\S]*⟦doc request cancel:<ref>⟧⟦\/doc⟧/u);
  assert.doesNotMatch(renderAgentTurnMessage(humanMsg, { instanceId: "ch-1:2" }, "2026-12-04T00:35:01.000Z"), /Open question card/u);
  assert.doesNotMatch(renderAgentTurnMessage(framed({ from: agentFrom, body: "Ok" }), { instanceId: "ch-1:1", openQuestionsForSender: openQ["ch-1:1"] }, "2026-12-04T00:35:02.000Z"), /Open question card/u);
});

test("single ChannelMessage shape contract, live delivery parser bounds, and presence batching", async () => {
  // 1) Protocol single-shape guardrails & field completeness.
  const MESSAGE_FIELDS = new Set(declaredFields(
    fs.readFileSync(new URL("../../protocol/src/channel-message.ts", import.meta.url), "utf8"),
    "export interface ChannelMessage {",
  ));
  const authority = fs.readFileSync(new URL("../../protocol/src/authority.ts", import.meta.url), "utf8");
  const human = fs.readFileSync(new URL("../../protocol/src/connections/human.ts", import.meta.url), "utf8");
  const agent = fs.readFileSync(new URL("../../protocol/src/connections/agent-instance.ts", import.meta.url), "utf8");
  assert.equal(authority.includes("interface ChannelHistoryEntry"), false);
  for (const src of [human, agent, authority]) assert.equal(/extends ChannelMessage\b/u.test(src), false);
  assert.match(human, /type: "channel_message_received";\s*\n\s*message: ChannelMessage;/u);
  for (const f of declaredFields(agent, "interface AgentChannelDelivery {")) if (f !== "message") assert.equal(MESSAGE_FIELDS.has(f), false, f);

  const paragraphCoauthors = [{ kind: "user", userId: "editor-2", label: "Second writer" }];
  const fullRecalled = channelMessage({
    paragraphCoauthors,
    ...BASE, messageId: "m-1", channelId: "ch-1", position: "00000000000000000011", parentMessageId: "mp", afterMessageId: "m0", entityVersion: 2, bodyHash: "a".repeat(64),
    replyToMessageId: "m0", replyTo: { messageId: "m0", author: "L", body: "q" }, attachments: [{ id: "a1", name: "s.png" }], appMentions: [{ token: "@a", appId: "a", appName: "A", status: "available" }],
    metadata: { xmatrixSystemNotice: true }, mentionReadStatuses: [{ targetId: "u:1", targetKind: "user", label: "Y", status: "unread" }],
    reactions: [{ emoji: "👍", reactors: [{ identityId: "u:1", label: "Y" }] }],
    thread: { channelId: "t1", updatedAt: BASE.sentAt, replyCount: 1, replies: [{ ...BASE, messageId: "r1", channelId: "t1", sequence: 2 }] },
    editedAt: BASE.sentAt, editedBy: BASE.from, editStart: 0, previousBody: "old", movedAt: BASE.sentAt, movedBy: BASE.from, recalledAt: BASE.sentAt, recalledBy: BASE.from,
  });
  assert.deepEqual([fullRecalled.bodyHash, fullRecalled.editStart, fullRecalled.previousBody], [undefined, undefined, undefined]);
  const published = channelMessage({
    ...fullRecalled, paragraphCoauthors, recalledAt: undefined, recalledBy: undefined, editStart: 0, previousBody: "old", entityVersion: 2, bodyHash: "a".repeat(64),
    annotations: [
      { namespace: "xmatrix.questionnaire", authorUserId: "system:xmatrix", payload: { state: "answered", answers: { b: ["main"] } } },
      { id: "xmatrix.command-result:m-1:c", namespace: "xmatrix.command-result", authorUserId: "system:xmatrix", payload: { controls: [{ kind: "effort", target: "c:1", status: "switched", selected: "max" }] } },
    ],
  });
  const deleted = channelMessage({ ...fullRecalled, paragraphCoauthors, body: "", recalledAt: undefined, recalledBy: undefined, deletedAt: BASE.sentAt, entityVersion: 3, bodyHash: "a".repeat(64) });
  assert.deepEqual([published.paragraphCoauthors, fullRecalled.paragraphCoauthors, deleted.paragraphCoauthors], [paragraphCoauthors, undefined, undefined]);
  assert.deepEqual([...new Set([...Object.keys(fullRecalled), ...Object.keys(published), ...Object.keys(deleted)])].sort(), [...MESSAGE_FIELDS].sort());
  const hFrame = humanChannelDeliveryFrame({ ...BASE, recipientUserIds: ["u1"], clientMessageId: "c1" });
  assert.deepEqual(Object.keys(hFrame).sort(), ["clientMessageId", "message", "type"]);
  for (const bad of [{ messageId: "  " }, { sequence: 0 }, { from: undefined }, { body: undefined }, { sentAt: "" }]) assert.equal(channelMessage({ ...BASE, ...bad }), undefined);

  // 2) Live delivery parser bounds (XMATRIX-HUB-7C), position/move/edit/tombstone fields.
  const notice = agentTurnFailureAppendCommand({ runId: "r1", instanceId: "bc32149d-b76d-5173-8384-272cfcc65081:1", executionKey: "e1", agentId: "codex", agentName: "codex", ownerUserId: "o1", channelId: "ch-1", senderSnapshot: {}, detail: "At capacity" });
  const env = { channelId: "ch-1", messageId: notice.messageId, body: notice.body, sequence: 1, sentAt: "2026-10-12T14:01:54.828Z", from: { kind: "agent", label: "codex" }, recipientUserIds: ["o1"], metadata: notice.payload.residual.appMetadata };
  for (const parse of [parseAgentChannelLiveDelivery, parseHumanChannelLiveDelivery]) {
    assert.equal(parse(env)?.messageId, notice.messageId);
    assert.equal(parse({ ...env, messageId: "界".repeat(100) })?.messageId, "界".repeat(100));
    for (const bad of [{ messageId: "x".repeat(301) }, { messageId: "界".repeat(101) }, { messageId: "" }, { channelId: "x".repeat(161) }, { sequence: 0 }, { body: "x".repeat(65537) }]) assert.equal(parse({ ...env, ...bad }), undefined);
    const mv = parse({ ...env, deliveryKind: "update", entityVersion: 3, position: "00000000000000000011", parentMessageId: "mp", afterMessageId: "ma", movedAt: "2026-12-02T00:10:00.000Z", movedBy: { kind: "agent", label: "c", instanceId: "ch:2" }, editedAt: "2026-12-02T00:05:00.000Z", previousBody: "prev" });
    assert.deepEqual([mv?.position, mv?.parentMessageId, mv?.afterMessageId, mv?.movedAt, mv?.previousBody], ["00000000000000000011", "mp", "ma", "2026-12-02T00:10:00.000Z", "prev"]);
    assert.equal(parse({ ...env, deliveryKind: "update", entityVersion: 3, body: "", metadata: undefined, recalledAt: "2026-12-04T10:02:00.000Z", previousBody: "secret" })?.previousBody, undefined);
  }
  assert.equal(parseAgentChannelLiveDelivery({ ...env, entityVersion: 1, bodyHash: "a".repeat(64) }).bodyHash, "a".repeat(64));
  assert.equal(parseAgentChannelLiveDelivery({ ...env, entityVersion: 1, bodyHash: "short" }).bodyHash, undefined);
  assert.equal(parseAgentChannelLiveDelivery({ ...env, position: "bad!" }).position, undefined);

  // 3) Agent presence delivery body sizing, validation, serialized list, and batching.
  const rec = (o = {}) => ({ userId: "u1", digest: true, card: true, channel: true, immediate: [], ...o });
  const bigBody = channelAgentPresenceDeliveryBody({ channelId: "ch-1", reason: "update", card: { id: "i1", name: "Codex", type: "agent", lifetime: "short", status: "online" }, channel: { id: "ch-1", name: "w", topic: "x".repeat(300_000) }, recipients: [rec(), rec({ userId: "u2", card: false })] });
  assert.deepEqual([JSON.parse(bigBody).channel, JSON.parse(bigBody).recipients.map((r) => r.channel)], [undefined, [false, false]]);
  assert.equal(channelAgentPresenceDeliveryBody({ channelId: "ch-1", reason: "connect", recipients: [] }), undefined);
  assert.equal(parseChannelAgentPresenceDelivery({ channelId: "ch-1", reason: "update", recipients: [rec()], channel: { id: "other" } }), undefined);
  assert.equal(parseChannelAgentPresenceDelivery({ channelId: "ch-1", reason: "nope", recipients: [rec()] }), undefined);
  assert.ok(parseChannelAgentPresenceDelivery({ channelId: "ch-1", reason: "disconnect", lifecycle: { type: "agent_lifecycle", channelId: "ch-1", agentId: "a1" }, observable: { type: "observable_event", event: { id: "e1", type: "agent_disconnected" } }, recipients: [rec({ digest: false, card: false, channel: false, immediate: ["lifecycle", "observable"] })] }));

  const members = new Map([
    ["ch-b", { "ib": { kind: "agent", label: "Zed", email: "z@e.t", registration: { ownerUserId: "ob", machineId: "m1", harness: "codex" }, instances: [{ id: "ib", channelInstanceId: "2", label: "Zed:2", status: "busy", connectedAt: BASE.sentAt, lastSeenAt: BASE.sentAt, model: "gpt-5.4" }, { id: "ioff", label: "Zed:3", status: "offline", connectedAt: BASE.sentAt, lastSeenAt: BASE.sentAt }] } }],
    ["ch-a", { "ia": { kind: "agent", label: "Ada", registration: { ownerUserId: "oa", machineId: "m1", harness: "claude" }, instances: [{ id: "ia", label: "Ada:1", status: "online", connectedAt: BASE.sentAt, lastSeenAt: BASE.sentAt }] } }],
  ]);
  assert.deepEqual(serializedAgentsFromPresence(members).map((a) => a.instanceId), ["ia", "ib"]);

  const records = Array.from({ length: 601 }, (_, i) => ({ id: `ch-1:${i + 1}`, channelId: "ch-1", channelInstanceId: String(i + 1), agentName: "codex", label: `codex:${i + 1}`, registration: { ownerUserId: "o", machineId: "m", harness: "codex" }, cwd: "中".repeat(1_900), connectedAt: "2026-11-06T19:00:00Z", lastSeenAt: "2026-11-06T19:00:00Z", status: i === 600 ? "offline" : "busy", revision: { version: 3, sequence: 1 } }));
  const del = { channelId: "ch-1", reason: "update", recipients: [rec({ card: false, channel: false, digest: false })] };
  assert.equal(channelAgentPresenceDeliveryBody({ ...del, records }), undefined);
  assert.equal(await readChannelAgentPresenceDelivery(new Request("https://r/p", { method: "POST", body: " ".repeat(256_001) })), undefined);
  const delivered = channelInstanceRecordBatches(records, del).flatMap((batch) => {
    const b = channelAgentPresenceDeliveryBody({ ...del, records: batch });
    assert.ok(Buffer.byteLength(b) <= 256_000);
    return parseChannelAgentPresenceDelivery(JSON.parse(b)).records;
  });
  assert.deepEqual(delivered, records);
});
