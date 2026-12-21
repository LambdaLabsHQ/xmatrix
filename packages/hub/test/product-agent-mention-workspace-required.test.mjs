import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageAuthorityError } from "@xmatrix/db";

import {
  orchestrateProductNewConversationStart,
  parseProductHandoffInstanceMentions,
} from "../src/product-agent-mention.ts";
import {
  isAbsoluteLocalPath,
  repoSummonReference,
} from "@xmatrix/protocol";
import {
  parseProductAgentStopCommand,
} from "../src/product-agent-intervention.ts";
import {
  dispatchProductAgentSystemNotice,
  productAgentSystemNoticeId,
  productAgentSystemNoticeSenderSnapshot,
} from "../src/product-agent-mention-authority-adapter.ts";
import { dispatchPreparedAgentLaunches } from "../src/postgres-agent-launch-publish.ts";

test("indented code stop examples are never parsed as stop commands", () => {
  for (const command of ["@codex:stop", "/stop all", "xmatrix stop all"]) {
    assert.equal(parseProductAgentStopCommand(`    ${command}`), undefined);
    assert.ok(parseProductAgentStopCommand(`  ${command}`));
  }
});

test("filesystem paths are never treated as owner/repo summon refs", () => {
  assert.equal(repoSummonReference("/tmp/project"), undefined);
  assert.equal(repoSummonReference("C:\\Users\\dev\\project"), undefined);
  assert.equal(repoSummonReference("./local"), undefined);
  assert.equal(repoSummonReference("LambdaLabsHQ/xmatrix"), "LambdaLabsHQ/xmatrix");
});

test("agent new local-path syntax requires an absolute path", () => {
  assert.equal(isAbsoluteLocalPath("/Users/dev/xmatrix"), true);
  assert.equal(isAbsoluteLocalPath("C:\\Users\\dev\\xmatrix"), true);
  assert.equal(isAbsoluteLocalPath("\\\\server\\share\\xmatrix"), true);
  assert.equal(isAbsoluteLocalPath("./xmatrix"), false);
  assert.equal(isAbsoluteLocalPath("../xmatrix"), false);
  assert.equal(isAbsoluteLocalPath("~/xmatrix"), false);
  assert.equal(isAbsoluteLocalPath("workspace:8ee40ca9"), false);
});

test("system notices are idempotent for one source message and body", async () => {
  const first = await productAgentSystemNoticeId("msg-1", "ch-1", "could not start");
  const replay = await productAgentSystemNoticeId("msg-1", "ch-1", "could not start");
  const changed = await productAgentSystemNoticeId("msg-1", "ch-1", "different notice");

  assert.equal(first, replay);
  assert.notEqual(first, changed);
  assert.match(first, /^system:msg-1:[a-f0-9]{64}$/u);
});

test("system notices carry the trusted xMatrix sender snapshot required by Authority", () => {
  assert.deepEqual(productAgentSystemNoticeSenderSnapshot("user:one@example.com"), {
    identityId: "user:user:one@example.com",
    kind: "user",
    userId: "user:one@example.com",
    email: "user_one_example.com@unknown.invalid",
    label: "xMatrix",
    name: "xMatrix",
    avatarUrl: "/brand/xmatrix-management-icon.png",
  });
});

test("fully rejected PostgreSQL prepare does not wake the Launch coordinator", async () => {
  let touched = false;
  const coordinator = new Proxy({}, {
    get() {
      touched = true;
      throw new Error("empty Launch set must not touch coordinator");
    },
  });
  assert.equal(await dispatchPreparedAgentLaunches({
    env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: coordinator },
    channelId: "ch-rejected",
    launchIds: [],
  }), "skipped");
  assert.equal(touched, false);
});

test("prepared PostgreSQL Launch wake goes to its own Channel's coordinator with shard and IDs", async () => {
  const requests = [];
  const coordinator = {
    idFromName(name) {
      assert.equal(name, "ch-1", "one coordinator per Channel, addressed by Channel id");
      return "coordinator-id";
    },
    get(id) {
      assert.equal(id, "coordinator-id");
      return { async fetch(url, init) {
        requests.push({ url, init });
        return new Response(null, { status: 204 });
      } };
    },
  };
  assert.equal(await dispatchPreparedAgentLaunches({
    env: { RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: coordinator },
    channelId: "ch-1",
    launchIds: ["launch-1", "launch-2"],
    shardId: "shard-1",
  }), "woken");
  assert.equal(requests.length, 1);
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    channelId: "ch-1",
    launchIds: ["launch-1", "launch-2"],
    shardId: "shard-1",
    work: ["launch"],
  });
});

test("Agent rejection notice appends through current channel message authority", async () => {
  const appends = [];
  await dispatchProductAgentSystemNotice({
    env: {},
    actorUserId: "user-1",
    sourceMessageId: "msg-rejected",
    channelId: "ch-rejected",
    body: "xMatrix could not start @agent.",
    async append(env, channelId, command) {
      appends.push({ env, channelId, command });
      return { sequence: 1, committedAt: "2026-09-05T00:00:00.000Z" };
    },
  });
  assert.equal(appends.length, 1);
  assert.equal(appends[0].channelId, "ch-rejected");
  assert.equal(appends[0].command.channelId, "ch-rejected");
  assert.equal(appends[0].command.body, "xMatrix could not start @agent.");
  assert.equal(appends[0].command.messageKind, "xmatrix.system.runtime-failure");
  assert.equal(appends[0].command.residual.appMetadata.xmatrixSystemNotice, true);
});

test("a refused system notice carries the message authority's code", async () => {
  await assert.rejects(dispatchProductAgentSystemNotice({
    env: {},
    actorUserId: "user-1",
    sourceMessageId: "msg-archived",
    channelId: "ch-archived",
    body: "Reborn failed.",
    async append() {
      throw new MessageAuthorityError("channel_archived", 409, "Channel is archived");
    },
  }), (error) => error.code === "channel_archived" && /\(409\): Channel is archived/.test(error.message));
});

test("handoff mention parse uses the shared existing-to-new grammar", () => {
  const mentions = parseProductHandoffInstanceMentions(
    "@claude-mba:1:handoff:@grok-daniel-windows continue the lease fix",
  );
  assert.equal(mentions.length, 1);
  assert.equal(mentions[0].sourceAgentName, "claude-mba");
  assert.equal(mentions[0].channelInstanceId, 1);
  assert.equal(mentions[0].successorName, "grok-daniel-windows");
  assert.equal(
    parseProductHandoffInstanceMentions("@claude-mba:1:handoff:@grok-daniel-windows:2").length,
    0,
  );
  assert.equal(
    parseProductHandoffInstanceMentions("@grok-daniel-windows:handoff:@claude-mba:1").length,
    0,
  );
});

test("a new conversation's first message asks Jev which harness to summon and a no summons nothing", async () => {
  const decisions = [];
  const diagnostics = [];
  const port = (autoName, outcome) => ({
    async getChannel(id) { return { id, spaceId: "space-1", mode: "open", metadata: autoName ? { autoName: true } : {} }; },
    async decideFirstMessageLaunch(decision) {
      decisions.push(decision);
      if (typeof outcome === "string") throw Object.assign(new Error(outcome), { code: outcome });
      return outcome ?? { claimed: true, harness: "codex" };
    },
    reportDiagnostic(value) { diagnostics.push(value); },
  });
  const input = { channelId: "ch-1", messageId: "m-1", body: "fix the flaky login test" };

  assert.deepEqual(await orchestrateProductNewConversationStart({ ...input, port: port(false) }), {});
  assert.equal(decisions.length, 0, "a named conversation is not a new one");

  assert.deepEqual(await orchestrateProductNewConversationStart({ ...input, port: port(true) }), { harness: "codex" });
  assert.deepEqual(decisions[0], { channelId: "ch-1", messageId: "m-1", body: input.body, window: false });

  assert.deepEqual(await orchestrateProductNewConversationStart({ ...input, port: port(true, { claimed: true }) }), {});
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...input, authorKind: "user",
    port: port(true, { claimed: false }) }), {});
  assert.equal(decisions.at(-1).window, true, "a Human's first message gives its author the window");
  assert.equal(diagnostics.length, 0);
  assert.deepEqual(await orchestrateProductNewConversationStart({ ...input, port: port(true, "registration_not_found") }),
    { refused: "registration_not_found" });
  assert.deepEqual(diagnostics.map(value => value.error), ["registration_not_found"]);
});

test("page and message discussions use the first-message choice despite their passage title", async () => {
  const body = "> Fill Pantry\n\n— [Fill Pantry › Fill Pantry](https://xmatrix.sh/app/space/pages?page=page-1)\n\n这个项目是怎么决策要做的";
  const decisions = [];
  for (const metadata of [
    { fromPageId: "page-1" },
    { fromChannelId: "source-channel", fromMessageId: "source-message" },
  ]) {
    const port = {
      async getChannel(id) { return { id, name: "“Fill Pantry”", metadata }; },
      async decideFirstMessageLaunch(input) { decisions.push(input); return { claimed: true, harness: "codex" }; },
    };
    assert.deepEqual(await orchestrateProductNewConversationStart({ channelId: "discussion", messageId: "first",
      body, authorKind: "user", port }), { harness: "codex" });
    assert.deepEqual(decisions.at(-1), { channelId: "discussion", messageId: "first", body, window: true, preferFastReply: true });
  }
  assert.equal(decisions.length, 2);

  for (const channel of [null, { metadata: {} }, { metadata: { fromPageId: true } },
    { metadata: { fromPageId: " " } }, { metadata: { fromMessageId: "source-message" } },
    { metadata: { fromChannelId: "source-channel" } },
    { archivedAt: "2026-10-19T00:00:00Z", metadata: { fromPageId: "page-1" } }]) {
    assert.deepEqual(await orchestrateProductNewConversationStart({ channelId: "discussion", messageId: "first",
      body, authorKind: "user", port: { async getChannel() { return channel; },
        async decideFirstMessageLaunch() { assert.fail("ineligible Channel must not ask Jev"); } } }), {});
  }
  assert.deepEqual(await orchestrateProductNewConversationStart({ channelId: "discussion", messageId: "first",
    body: " \n ", authorKind: "user", port: { async getChannel() { return { metadata: { fromPageId: "page-1" } }; },
      async decideFirstMessageLaunch() { assert.fail("empty draft must not ask Jev"); } } }), {});
});

test("human-authored settled first messages share one speed-ranked path across new channels and Chrome selections", async () => {
  const head = "> Is this a question?\n\n— [Article](https://example.test/article)\n\n";
  const check = async (body, authorKind = "user", metadata = { autoName: true }) => {
    let decision;
    await orchestrateProductNewConversationStart({
      channelId: "ch", messageId: "msg", body, authorKind,
      port: {
        async getChannel(id) { return { id, metadata }; },
        async decideFirstMessageLaunch(input) { decision = input; return { claimed: false }; },
      },
    });
    return decision?.preferFastReply;
  };
  for (const metadata of [
    { autoName: true },
    { autoName: true, createdBy: "web" },
    { autoName: true, createdBy: "chrome-extension" },
  ]) {
    assert.equal(await check("我们那个秒开 AI 的频道在哪里", "user", metadata), true);
    assert.equal(await check("帮我比较一下", "user", metadata), true);
    assert.equal(await check("What does this mean?", "user", metadata), true);
    assert.equal(await check(head + "帮我比较一下", "user", metadata), true);
    assert.equal(await check(head + "这里指什么？", "user", metadata), true);
    // The first authored character is enough even beside a discussion quote.
    assert.equal(await check(`${head}为`, "user", metadata), true);
    assert.equal(await check("a", "user", metadata), true);
    const image = `![shot.png](xmatrix:channel-media/${"b".repeat(64)}.png)`;
    assert.equal(await check(image + "\n\n查", "user", metadata), true);
    for (const draft of [head, "", image]) {
      assert.equal(await check(draft, "user", metadata), undefined, draft);
    }
  }
  assert.equal(await check("这里指什么？", "agent", { autoName: true }), undefined);
  assert.equal(await check(head + "这里指什么？", "agent", { autoName: true, createdBy: "chrome-extension" }), undefined);
});
