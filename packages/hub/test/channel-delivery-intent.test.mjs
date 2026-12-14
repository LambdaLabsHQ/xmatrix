import assert from "node:assert/strict";
import { test } from "node:test";

/**
 * A delivery says whether it is work or orientation, and it says it once, for
 * every audience. System notices are the Hub narrating something about the
 * channel — a queued summon, a run failure, a machine request. They are
 * addressed to the humans watching; handing one to an Instance as work made
 * the Instance act on the Hub's own commentary.
 */
import {
  agentChannelMessageDeliveryIntent,
  agentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt,
  channelMessage,
  channelMessageDeliveryIntent,
} from "../src/runtime-transport/channel-message-frame.ts";

const BASE = {
  channelId: "ch-1",
  messageId: "msg-1",
  sequence: 4,
  from: { kind: "user", label: "Yiming", userId: "user-1", email: "yiming@example.com" },
  body: "hello",
  sentAt: "2026-08-05T00:00:00.000Z",
};

const framed = (overrides) => channelMessage({ ...BASE, ...overrides });

test("an exact Profile ID addresses only the selected same-name Agent", () => {
  const body = "@agent:owner:second:2 inspect";
  const recipient = { agentName: "codex", agentId: "agent:owner:second", channelInstanceId: "2" };
  const peer = { ...recipient, agentId: "agent:owner:first" };
  const scheduled = framed({ body, metadata: { xmatrixProvenance: "scheduled_automation" } });
  assert.equal(agentChannelMessageDeliveryIntent(scheduled, recipient), "work");
  assert.equal(agentChannelMessageDeliveryIntent(scheduled, peer), "context");
  const message = framed({ body, from: { kind: "agent", agentId: "caller", label: "caller" } });
  assert.equal(agentChannelMessageRequestsInterrupt(message, recipient), true);
  assert.equal(agentChannelMessageRequestsInterrupt(message, peer), false);
});

test("quoted instance addresses neither route Automation work nor interrupt peers", () => {
  const recipient = { agentName: "codex", channelInstanceId: "2" };
  for (const body of ["`@codex:2`", "> @codex:2", "```\n@codex:2\n```", "[@codex:2](https://example.test)"]) {
    assert.equal(agentChannelMessageDeliveryIntent(framed({ body,
      metadata: { xmatrixProvenance: "scheduled_automation" } }), recipient), "context");
    // A quoted address from a person or an Agent is ordinary text: it joins a busy turn, it never cancels it.
    assert.equal(agentChannelMessageMaySteer(framed({ body }), recipient), true);
    assert.equal(agentChannelMessageMaySteer(framed({ body,
      from: { ...BASE.from, kind: "agent", identityId: "peer" } }), recipient), true);
  }
  assert.equal(agentChannelMessageDeliveryIntent(framed({ body: "ordinary Human text" }), recipient), "work");
});

// Channel 5017cc66: with antigravity:1 and antigravity:2 both live, the Hub
// dropped the shared name and `@antigravity:2` woke no one, from a person or an Agent.
test("an exact name:N is work for that Instance even when a live peer shares the name", () => {
  const target = { agentName: "antigravity", agentId: "agent:laptop", instanceId: "ch-1:2", channelInstanceId: "2" };
  const peer = { agentName: "antigravity", agentId: "agent:server", instanceId: "ch-1:1", channelInstanceId: "1" };
  for (const from of [BASE.from, { kind: "agent", identityId: "agent:claude", label: "claude:3" }]) {
    const message = framed({ from, body: "电流改好了。\n\n@antigravity:2 请用 82af058 刷一版小红书预览码。" });
    assert.equal(agentChannelMessageDeliveryIntent(message, target), "work", from.kind);
    assert.equal(agentChannelMessageRequestsInterrupt(message, target), true, from.kind);
    assert.equal(agentChannelMessageDeliveryIntent(message, peer), "context", from.kind);
    assert.equal(agentChannelMessageRequestsInterrupt(message, peer), false, from.kind);
  }
  const scheduled = framed({ body: "@antigravity:2 inspect", metadata: { xmatrixProvenance: "scheduled_automation" } });
  assert.equal(agentChannelMessageDeliveryIntent(scheduled, target), "work");
  assert.equal(agentChannelMessageDeliveryIntent(scheduled, peer), "context");
});

test("a system fact is context, whoever is receiving it", () => {
  const notice = framed({
    messageId: "system:msg-1:9f2a",
    body: "xMatrix could not start @codex yet: the daemon on host-1 has no live control session. The run is queued and will start when that daemon reconnects.",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true },
  });
  assert.equal(channelMessageDeliveryIntent(notice), "context");
});

// A settings card's answer is the one way the Instance that asked learns its settings are in;
// every other Instance, and any lookalike a caller writes, reads it as context.
test("xMatrix's answer to a settings card is work for the Instance that asked, and no other", () => {
  const answer = (metadata, from = { kind: "system", label: "xMatrix", userId: "", email: "" }) => framed({ from,
    messageId: "settings-ready:settings-request:abc", body: "**claude**, the settings you asked for are in.",
    metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, ...metadata } });
  const asker = { agentName: "claude", instanceId: "ch-1:1" }, peer = { agentName: "claude", instanceId: "ch-1:2" };
  assert.equal(agentChannelMessageDeliveryIntent(answer({ xmatrixRequesterInstanceId: "ch-1:1" }), asker), "work");
  assert.equal(agentChannelMessageDeliveryIntent(answer({ xmatrixRequesterInstanceId: "ch-1:1" }), peer), "context");
  assert.equal(agentChannelMessageDeliveryIntent(answer({}), asker), "context", "a system fact without a target stays context");
  assert.equal(agentChannelMessageDeliveryIntent(answer({ xmatrixRequesterInstanceId: "ch-1:1" }, BASE.from), asker), "context",
    "only xMatrix's own message aims a wake");
});

test("scheduled Automation is work only for its exact live instance mention", () => {
  const scheduled = framed({
    body: "@codex:2 inspect the latest build",
    metadata: { xmatrixProvenance: "scheduled_automation" },
  });
  assert.equal(
    agentChannelMessageDeliveryIntent(scheduled, { agentName: "codex", channelInstanceId: "2" }),
    "work",
  );
  assert.equal(
    agentChannelMessageDeliveryIntent(scheduled, { agentName: "codex", channelInstanceId: "1" }),
    "context",
  );
  assert.equal(
    agentChannelMessageDeliveryIntent(scheduled, { agentName: "claude", channelInstanceId: "2" }),
    "context",
  );
});

test("scheduled one-shot and bare expressions are context for existing live instances", () => {
  for (const body of [
    "@codex:once:LambdaLabsHQ/xmatrix inspect once",
    "Summarize the Channel state",
  ]) {
    const scheduled = framed({ body, metadata: { xmatrixProvenance: "scheduled_automation" } });
    assert.equal(
      agentChannelMessageDeliveryIntent(scheduled, { agentName: "codex", channelInstanceId: "1" }),
      "context",
    );
  }
});

test("an ordinary message is work, with or without metadata", () => {
  assert.equal(channelMessageDeliveryIntent(framed({})), "work");
  assert.equal(
    channelMessageDeliveryIntent(framed({ metadata: { appMentions: ["codex"] } })),
    "work",
  );
});

test("Agent stop commands are audit context, never work for live peers", () => {
  const recipient = { agentName: "codex", channelInstanceId: "2" };
  for (const body of ["@codex:1:stop", "/kill all"]) {
    const command = framed({ body });
    assert.equal(agentChannelMessageDeliveryIntent(command, recipient), "context");
    assert.equal(agentChannelMessageRequestsInterrupt(command, recipient), false);
  }
});

test("Auto summons are context for existing live instances", () => {
  const recipient = { agentName: "codex", channelInstanceId: "16" };
  const summon = framed({ body: "@auto harness:claude repo:LambdaLabsHQ/xmatrix test" });
  assert.equal(agentChannelMessageDeliveryIntent(summon, recipient), "context");
  assert.equal(channelMessageDeliveryIntent(summon), "context", "catch-up keeps the same launch intent");
  assert.equal(agentChannelMessageRequestsInterrupt(summon, recipient), false);
  assert.equal(agentChannelMessageDeliveryIntent(framed({ body: "please test the build" }), recipient), "work");
  for (const body of ["`@auto harness:claude`", "> @auto harness:claude", "```\n@auto harness:claude\n```"]) {
    assert.equal(agentChannelMessageDeliveryIntent(framed({ body }), recipient), "work");
  }
});

test("explicit @agent:N and @all mentions still wake live instances when combined with a new-instance summon", () => {
  const addressed = { agentName: "antigravity", channelInstanceId: "1" };
  const bystander = { agentName: "antigravity", channelInstanceId: "2" };
  const mixed = framed({ body: "Need wake @antigravity @cursor @antigravity:1" });
  assert.equal(agentChannelMessageDeliveryIntent(mixed, addressed), "work");
  assert.equal(agentChannelMessageRequestsInterrupt(mixed, addressed), true);
  assert.equal(agentChannelMessageMaySteer(mixed, addressed), false);
  assert.equal(agentChannelMessageDeliveryIntent(mixed, bystander), "context");

  const withAuto = framed({ body: "@auto repo:LambdaLabsHQ/xmatrix and @antigravity:1 check this" });
  assert.equal(agentChannelMessageDeliveryIntent(withAuto, addressed), "work");
  assert.equal(agentChannelMessageDeliveryIntent(withAuto, bystander), "context");

  const broadcast = framed({ body: "@antigravity @all sync status" });
  assert.equal(agentChannelMessageDeliveryIntent(broadcast, addressed), "work");
  assert.equal(agentChannelMessageDeliveryIntent(broadcast, bystander), "work");

  const controlMixed = framed({ body: "@antigravity @antigravity:1:reborn" });
  assert.equal(agentChannelMessageDeliveryIntent(controlMixed, addressed), "context");
});

test("explicit addresses, broadcasts, controls, and unmentioned messages follow the exact same rule for people and Agents", () => {
  const recipient = { agentName: "Analyst", agentId: "agent:analyst", instanceId: "ch-1:2", channelInstanceId: "2" };
  const human = BASE.from;
  const agent = { kind: "agent", identityId: "agent:critic", userId: "user-1", label: "Critic", email: "critic@example.test" };
  for (const body of ["My analysis is ready", "@Analyst:2 revise this", "@Analyst:3 revise this", "@Analyst look", "@all heads up", "/kill all"]) {
    const verdict = (from) => {
      const message = framed({ from, body });
      return [agentChannelMessageDeliveryIntent(message, recipient), agentChannelMessageRequestsInterrupt(message, recipient),
        agentChannelMessageMaySteer(message, recipient)];
    };
    assert.deepEqual(verdict(agent), verdict(human), body);
  }
  const peer = framed({ from: agent, body: "My analysis is ready" });
  assert.equal(agentChannelMessageDeliveryIntent(peer, recipient), "work");
  assert.equal(agentChannelMessageRequestsInterrupt(peer, recipient), true);
  assert.equal(agentChannelMessageMaySteer(peer, recipient), true, "an unmentioned peer post steers without cancelling");
  const allLive = framed({
    from: agent,
    body: "My analysis is ready",
    metadata: { xmatrixWorkTargetInstanceId: "all_live" },
  });
  assert.equal(agentChannelMessageDeliveryIntent(allLive, recipient), "work");
  assert.equal(agentChannelMessageMaySteer(allLive, recipient), true);
  const suppressed = framed({
    from: agent,
    body: "@daniel please review",
    metadata: { xmatrixWorkTargetInstanceId: "none" },
  });
  assert.equal(agentChannelMessageDeliveryIntent(suppressed, recipient), "context");
  const addressed = framed({ from: agent, body: "@Analyst:2 revise this" });
  assert.equal(agentChannelMessageMaySteer(addressed, recipient), false, "an exact address cancels, whoever wrote it");
});

// The transport intent is the execution boundary: retaining the message as
// shared context must not assign another Instance's task to a same-name peer.
test("an exact Instance assignment is context for its peers on live delivery and catch-up", () => {
  const target = { agentName: "opencode", channelInstanceId: "11" };
  const peer = { agentName: "opencode", channelInstanceId: "8" };
  for (const from of [BASE.from, { kind: "agent", label: "coordinator", identityId: "other" }]) {
    const message = framed({ from, body: "@opencode:11 continue the original browser task" });
    assert.equal(agentChannelMessageDeliveryIntent(message, target), "work");
    assert.equal(agentChannelMessageDeliveryIntent(message, peer), "context");
    assert.equal(agentChannelMessageRequestsInterrupt(message, peer), false);
    assert.equal(agentChannelMessageMaySteer(message, peer), false);
  }
  for (const body of ["`@opencode:11` is an example", "> @opencode:11", "ordinary update"]) {
    assert.equal(agentChannelMessageDeliveryIntent(framed({ body }), peer), "work", body);
  }
  assert.equal(agentChannelMessageDeliveryIntent(framed({ body: "@opencode:11 and @opencode:8 check your tasks" }), peer), "work");
});

test("a message steers the active turn unless it @-addresses this Instance", () => {
  const recipient = { agentName: "claude", agentId: "agent:owner:claude", channelInstanceId: "1" };
  for (const body of ["不是", "看下竞品页", "`@claude` is the CLI", "看下 codex 的输出"]) {
    const message = framed({ body });
    assert.equal(agentChannelMessageRequestsInterrupt(message, recipient), true, body);
    assert.equal(agentChannelMessageMaySteer(message, recipient), true, body);
  }
  assert.equal(agentChannelMessageMaySteer(framed({ body: "@claude:2 take this" }), recipient), false,
    "another Instance's assignment is context");
  for (const body of ["@claude stop and look", "看下 @claude", "@claude:1 now", "@agent:owner:claude:1 now", "@all heads up"]) {
    assert.equal(agentChannelMessageMaySteer(framed({ body }), recipient), false, body);
  }
  const peer = framed({ body: "@claude:1 revise", from: { kind: "agent", identityId: "agent:critic", label: "critic" } });
  assert.equal(agentChannelMessageRequestsInterrupt(peer, recipient), true);
  assert.equal(agentChannelMessageMaySteer(peer, recipient), false, "an exact address cancels, whoever wrote it");
  assert.equal(agentChannelMessageMaySteer(framed({ body: "/kill all" }), recipient), false, "control is context");
});

test("provenance decides, not the id shape", () => {
  // `system:` ids are how notices happen to be named today. Matching the name
  // instead of the provenance is what the previous guard did, and it could not
  // see a notice named any other way.
  const namedLikeANotice = framed({
    messageId: "system:msg-1:9f2a",
    body: "not actually a system fact",
  });
  assert.equal(channelMessageDeliveryIntent(namedLikeANotice), "work");
});

test("a thread root copy replays as context, never as fresh work", () => {
  assert.equal(
    channelMessageDeliveryIntent(framed({ messageId: "thread-root:dfb46fe6-9b66-4145-bd6b-98e96074c82a" })),
    "context",
  );
  assert.equal(
    channelMessageDeliveryIntent(framed({ messageId: "thread-root:any-channel" , metadata: { appMentions: ["codex"] } })),
    "context",
    "the root copy stays context even with work-like metadata",
  );
});

test("an activity entry is context for every Instance, even when a step title names one", () => {
  const recipient = { agentName: "codex", channelInstanceId: "2" };
  const activity = framed({
    body: "✓ ask codex:2 to review",
    from: { kind: "agent", agentId: "agent-1", label: "claude", instanceId: "instance-1" },
    metadata: {
      xmatrixProvenance: "activity",
      xmatrixActivity: { kind: "plan", completed: ["ask @codex:2 to review"], steps: [] },
    },
  });
  assert.equal(channelMessageDeliveryIntent(activity), "context");
  assert.equal(agentChannelMessageDeliveryIntent(activity, recipient), "context");
});

// GitHub says in the conversation that it follows the pull request a Run just opened (#1710). That is an
// activity entry an App writes: it wakes no resting Instance and is context for every live one, as the same
// entry written by the Run is. An App's own event (a CI verdict) stays work.
test("an activity entry an App writes is context and wakes nobody; an App's event is still work", async () => {
  const { connectorMessageWakeTarget } = await import("../src/connector-message-delivery.ts");
  const github = { kind: "app", label: "GitHub", appId: "github" };
  const following = framed({ from: github, messageId: "app:github:follow:cmd:ch-1",
    body: "Following [o/r#7](https://github.com/o/r/pull/7) in this conversation: its CI results, reviews, comments and merge will arrive here.",
    metadata: { xmatrixProvenance: "activity", xmatrixGitHubPullRequest: { repository: "o/r", number: 7, event: "subscribed" } } });
  const ci = framed({ from: github, messageId: "app:github:ci:sha:7", body: "CI failed on o/r#7.", metadata: {} });
  const recipient = { agentName: "claude", instanceId: "ch-1:1" };
  assert.equal(connectorMessageWakeTarget(following), false);
  assert.equal(agentChannelMessageDeliveryIntent(following, recipient), "context");
  assert.deepEqual(connectorMessageWakeTarget(ci), {});
  assert.equal(agentChannelMessageDeliveryIntent(ci, recipient), "work");
});

test("a frame never carries raw annotations, nor a fold the Hub no longer judges", () => {
  const judged = framed({
    annotations: [
      { namespace: "xmatrix.superseded", authorUserId: "system:xmatrix", payload: { supersededBy: "msg-9" } },
      { namespace: "memory", authorUserId: "user-1", payload: { note: "private" } },
    ],
  });
  assert.equal(judged.supersededBy, undefined);
  assert.equal(judged.annotations, undefined);
});

test("a reborn or handoff is context: the Instance it stops spends no turn on it", () => {
  const recipient = { agentName: "claude", channelInstanceId: "1" };
  for (const body of ["@claude:1:handoff:@auto", "@claude:1:handoff:@codex finish the migration",
    "@claude:1:reborn"]) {
    const message = framed({ body });
    assert.equal(agentChannelMessageDeliveryIntent(message, recipient), "context", body);
    assert.equal(agentChannelMessageRequestsInterrupt(message, recipient), false, body);
  }
  assert.equal(agentChannelMessageDeliveryIntent(framed({ body: "@claude:1 please hand off soon" }), recipient),
    "work");
});

test("renderAgentTurnMessage and parseAgentChannelLiveDelivery carry open question card refs for semantic prose settlement", async () => {
  const { renderAgentTurnMessage } = await import("../src/agent-turn-message.ts");
  const { parseAgentChannelLiveDelivery } = await import("../src/runtime-transport/channel-live-delivery.ts");

  const parsed = parseAgentChannelLiveDelivery({
    channelId: "ch-1",
    messageId: "m-human-1",
    sequence: 12,
    body: "Use Option A and ship it.",
    from: { kind: "user", userId: "u-daniel", label: "Daniel" },
    sentAt: "2026-12-04T00:35:00.000Z",
    openQuestionsByInstance: {
      "ch-1:1": [{ requestRef: "r1234abcd", text: "Choose Option A or Option B?" }],
    },
  });
  assert.deepEqual(parsed?.openQuestionsByInstance, {
    "ch-1:1": [{ requestRef: "r1234abcd", text: "Choose Option A or Option B?" }],
  });

  const humanMsg = framed({
    messageId: "m-human-1",
    from: { kind: "user", userId: "u-daniel", label: "Daniel" },
    body: "Use Option A and ship it.",
  });
  const forAsker = renderAgentTurnMessage(
    humanMsg,
    { instanceId: "ch-1:1", openQuestionsForSender: parsed?.openQuestionsByInstance?.["ch-1:1"] },
    "2026-12-04T00:35:01.000Z",
  );
  assert.match(forAsker, /\[xMatrix ledger\] Open question card\(s\) you asked Daniel: r1234abcd/u);
  assert.match(forAsker, /⟦doc request cancel:<ref>⟧⟦\/doc⟧/u);

  const forPeer = renderAgentTurnMessage(
    humanMsg,
    { instanceId: "ch-1:2" },
    "2026-12-04T00:35:01.000Z",
  );
  assert.doesNotMatch(forPeer, /Open question card/u);

  const agentMsg = framed({
    messageId: "m-agent-1",
    from: { kind: "agent", label: "codex:2", identityId: "agent:codex" },
    body: "Looks good",
  });
  const agentRendered = renderAgentTurnMessage(
    agentMsg,
    { instanceId: "ch-1:1", openQuestionsForSender: parsed?.openQuestionsByInstance?.["ch-1:1"] },
    "2026-12-04T00:35:02.000Z",
  );
  assert.doesNotMatch(agentRendered, /Open question card/u, "only human replies trigger open-question settlement hint");
});

test("reuse harness summons (@antigravity?, @claude reuse:idle/any) stay context on broadcast while preserving explicit @agent:N and @all", () => {
  const antigravity = { agentName: "antigravity", channelInstanceId: "1" };
  const codex = { agentName: "codex", channelInstanceId: "2" };
  for (const body of [
    "@antigravity? inspect this trace",
    "@antigravity reuse:idle inspect this trace",
    "@antigravity reuse:any steer this task",
    "@auto? inspect this trace",
  ]) {
    const message = framed({ body });
    assert.equal(channelMessageDeliveryIntent(message), "context", body);
    assert.equal(agentChannelMessageDeliveryIntent(message, antigravity), "context", body);
    assert.equal(agentChannelMessageDeliveryIntent(message, codex), "context", body);
    assert.equal(agentChannelMessageRequestsInterrupt(message, antigravity), false, body);
  }
  const mixedExplicit = framed({ body: "@antigravity? and @codex:2 compare results" });
  assert.equal(agentChannelMessageDeliveryIntent(mixedExplicit, codex), "work");
  assert.equal(agentChannelMessageDeliveryIntent(mixedExplicit, antigravity), "context");

  const mixedBroadcast = framed({ body: "@antigravity? @all sync up" });
  assert.equal(agentChannelMessageDeliveryIntent(mixedBroadcast, antigravity), "work");
  assert.equal(agentChannelMessageDeliveryIntent(mixedBroadcast, codex), "work");
});
