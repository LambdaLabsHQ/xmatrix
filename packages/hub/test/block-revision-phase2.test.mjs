import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import * as decoding from "lib0/decoding";
import { MessageAuthorityError } from "@xmatrix/db";
import { isBlockPlacementsEnabled, mayBlockPlacementsBeEnabled } from "../src/block-placements-flag.ts";
import { isBlockRevisionsEnabled, mayBlockRevisionsBeEnabled } from "../src/block-revision-flag";
import { committedLiveRouting, publishChannelLiveDelivery } from "../src/channel-messages.ts";
import { connectorForCommand } from "../src/connectors/registry";
import { registerBlockRevisionRoutes, sanitizeBlockRevisionHistory } from "../src/index-routes-block-revisions.ts";
import { PAGE_MESSAGE_NOTICE } from "../src/page-session.ts";
import { deliverPageSessionBlockViewFrame } from "../src/page-session-do.ts";
import { dispatchProductBlockRevisionCommand } from "../src/product-block-revision-command";
import { productMessageControlFinishesBeforeResponse, productMessageWakesRestingInstances } from "../src/product-message-post-commit";
import { agentChannelMessageDeliveryIntent, channelMessageDeliveryIntent, shouldResolveDefaultWorkTarget } from "../src/runtime-transport/channel-message-frame.ts";
import { HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { createRelayRuntimeProductAdapter } from "../src/runtime-transport/relay-runtime-product-adapter.ts";
import { releaseChannelForVersion } from "../../../scripts/deploy-config.mjs";
import { agentRunAllowed } from "./support/agent-run-routes.mjs";
import { agentInstanceAttachment, AttachedSocket } from "./support/runtime-transport.mjs";

const hubSrcDir = fileURLToPath(new URL("../src/", import.meta.url));
const listTsFiles = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? listTsFiles(full) : entry.endsWith(".ts") ? [full] : [];
  }).sort();

const revRow = (revision, kind, body, basedOnRevision = null, extra = {}) => ({
  spaceId: "sp-1",
  blockId: "blk-1",
  revision,
  kind,
  contentHash: `h${revision}`,
  body,
  basedOnRevision,
  authors: [{ kind: "user", id: "u-1", label: "Daniel" }],
  createdAt: `2026-12-02T09:0${revision}:00.000Z`,
  updatedAt: `2026-12-02T09:0${revision}:00.000Z`,
  ...extra,
});

const historyResult = (currentVersion, recalledAt, revisions) => ({
  blockId: "blk-1",
  channelId: "ch-1",
  homeContainerId: "ch-1",
  currentVersion,
  recalledAt,
  revisions,
});

function hydratedHumanSocket(userId, extraSession = {}) {
  const at = new Date().toISOString();
  return new AttachedSocket({
    version: 1,
    domain: "human",
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
    session: {
      user: { id: userId, email: `${userId}@example.test`, name: userId },
      connectedAt: at,
      lastSeenAt: at,
      focusedChannelId: "ch-non-home",
      deviceClient: "web",
      clientVersion: "5.0.2",
      clientProtocolVersion: 2,
      ...extraSession,
    },
  });
}

test("block revision & placement flags default OFF, honor allowlist and explicit kill-switch", () => {
  assert.deepEqual(
    ["4.16.1-beta.90", "4.16.1", "1.0.0"].map(releaseChannelForVersion),
    ["beta", "stable", "stable"],
  );
  const flagSuites = [
    ["revisions", isBlockRevisionsEnabled, mayBlockRevisionsBeEnabled, "BLOCK_REVISIONS_ENABLED", "BLOCK_REVISIONS_SPACE_IDS"],
    ["placements", isBlockPlacementsEnabled, mayBlockPlacementsBeEnabled, "BLOCK_PLACEMENTS_ENABLED", "BLOCK_PLACEMENTS_SPACE_IDS"],
  ];
  for (const [label, isOn, mayBeOn, enabledKey, listKey] of flagSuites) {
    assert.equal(isOn({ XMATRIX_RELEASE_CHANNEL: "beta" }, "space-a"), false, `${label}: beta off`);
    assert.equal(mayBeOn({}), false, `${label}: empty off`);
    const allow = { [listKey]: "space-a, space-b" };
    assert.deepEqual([mayBeOn(allow), isOn(allow, "space-a"), isOn(allow, "space-c"), isOn(allow)], [true, true, false, false], `${label}: allowlist`);
    const killed = { ...allow, [enabledKey]: "false" };
    assert.deepEqual([mayBeOn(killed), isOn(killed, "space-a")], [false, false], `${label}: kill switch`);
    assert.equal(isOn({ [enabledKey]: "true" }, "any-space"), true, `${label}: global true`);
  }
});

test("Agent Run HTTP route gate admits Phase 4 block placement routes and keeps human-only reader closed", () => {
  const allowed = [
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/search"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["GET", "/api/spaces/sp-1/containers/c-1/block-events"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks/place"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks/blk-1/move"],
    ["PATCH", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["DELETE", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["POST", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
  ];
  const denied = [
    ["GET", "/api/spaces/sp-1/pages/p-1/reader/blocks"],
    ["POST", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["DELETE", "/api/spaces/sp-1/containers/c-1/blocks"],
    ["PUT", "/api/spaces/sp-1/containers/c-1/blocks/blk-1"],
    ["GET", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
    ["DELETE", "/api/spaces/sp-1/blocks/blk-1/transfer-home"],
    ["GET", "/api/spaces/sp-1/containers/c-1/blocks/blk-1/extra"],
    ["POST", "/api/spaces/sp-1/containers/c-1/block-events"],
  ];
  for (const [m, p] of allowed) assert.equal(agentRunAllowed(m, p), true, `${m} ${p}`);
  for (const [m, p] of denied) assert.equal(agentRunAllowed(m, p), false, `${m} ${p}`);
});

test("REPL @x:history/@x:undo controls stay quiet to Agents and connectors; revision routes clamp, sanitize, and surface 409", async () => {
  for (const body of ["@x:history blk-1", "@x:undo blk-1 v2", "/history blk-1", "/undo blk-1"]) {
    assert.equal(productMessageControlFinishesBeforeResponse(body), true, body);
    assert.equal(productMessageWakesRestingInstances(body), false, body);
    assert.equal(shouldResolveDefaultWorkTarget({ body, messageId: "cmd-1", messageKind: "xmatrix.message.text", senderKind: "user" }), false, body);
    assert.equal(
      agentChannelMessageDeliveryIntent(
        { messageId: "cmd-1", channelId: "ch-1", sequence: 1, body, from: { kind: "user", id: "u-1", label: "Ada" }, sentAt: "2026-12-02T09:00:00.000Z" },
        { agentName: "claude", instanceId: "inst-1", channelInstanceId: "1" },
      ),
      "context",
    );
    assert.equal(connectorForCommand(body), undefined, body);
  }

  const sanitized = sanitizeBlockRevisionHistory(historyResult(3, null, [
    revRow(3, "edit", "After recall", 2, { payloadBundleBase64: "secret-bundle" }),
    revRow(2, "recall", null, 1, { payloadBundleBase64: "secret-bundle" }),
    revRow(1, "create", "Pre-recall sensitive text", null, { payloadBundleBase64: "secret-bundle" }),
  ]));
  assert.equal("payloadBundleBase64" in sanitized.revisions[0], false);
  assert.deepEqual(sanitized.revisions.map((r) => r.body), ["After recall", null, null]);

  let seenHist, seenUndo;
  const app = new Hono();
  registerBlockRevisionRoutes(app, {
    requireAuth: async () => ({ id: "user-1", email: "daniel@example.test" }),
    mutationActor: async () => ({ principal: { kind: "user", id: "user-1" }, from: { kind: "user", id: "user-1", label: "Daniel" } }),
    history: async (_env, input) => {
      seenHist = input;
      return historyResult(2, null, [
        revRow(2, "edit", "Agent revised block", 1, { payloadBundleBase64: "secret" }),
        revRow(1, "create", "Original human block"),
      ]);
    },
    undo: async (_env, channelId, input) => {
      seenUndo = { channelId, input };
      if (input.expectedEntityVersion === 1) throw new MessageAuthorityError("block_undo_conflict", 409, "Concurrent edit detected");
      return {
        entityVersion: 3,
        restoredFromRevision: 1,
        message: { messageId: "msg-1", channelId, body: "Original human block", editedAt: "2026-12-02T17:10:00.000Z", editedBy: { kind: "user", label: "Daniel", userId: "user-1" } },
      };
    },
  });

  const histRes = await app.request("/api/channels/ch-1/messages/msg-1/revisions?limit=999");
  assert.equal(histRes.status, 200);
  assert.equal(seenHist.limit, 50);
  const histJson = await histRes.json();
  assert.equal(histJson.revisions[0].body, "Agent revised block");
  assert.equal("payloadBundleBase64" in histJson.revisions[0], false);

  const okUndo = await app.request("/api/channels/ch-1/messages/msg-1/undo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ targetRevision: 1, expectedEntityVersion: 2 }),
  });
  assert.equal(okUndo.status, 200);
  assert.deepEqual([seenUndo.input.targetRevision, seenUndo.input.expectedEntityVersion], [1, 2]);
  assert.equal((await okUndo.json()).message.body, "Original human block");

  const conflictUndo = await app.request("/api/channels/ch-1/messages/msg-1/undo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedEntityVersion: 1 }),
  });
  assert.equal(conflictUndo.status, 409);
  assert.equal((await conflictUndo.json()).code, "block_undo_conflict");
});

test("dispatchProductBlockRevisionCommand enforces flags, redacts recalled history, and formats receipts", async () => {
  const recorded = [];
  const runCmd = (overrides, deps = {}) => dispatchProductBlockRevisionCommand(
    { env: { BLOCK_REVISIONS_SPACE_IDS: "sp-1" }, channelId: "ch-1", messageId: "cmd", actorUserId: "u-1", senderKind: "user", senderId: "u-1", command: { kind: "undo", blockId: "blk-1" }, ...overrides },
    { recordResult: async (_e, payload) => recorded.push(payload), ...deps },
  );

  let touched = false;
  const disabled = await runCmd(
    { env: { XMATRIX_RELEASE_CHANNEL: "beta" }, command: { kind: "history", blockId: "blk-1" } },
    { history: async () => { touched = true; }, undo: async () => { touched = true; } },
  );
  assert.deepEqual([touched, disabled.code], [false, "block_revisions_disabled"]);

  const cases = [
    {
      overrides: { command: { kind: "history", blockId: "blk-1", limit: 5 } },
      deps: { history: async () => historyResult(2, null, [revRow(2, "edit", "edited text", 1), revRow(1, "create", "initial text")]) },
      code: "block_history",
      match: /v2 \[edit <- v1\].*edited text/u,
    },
    {
      overrides: { command: { kind: "history", blockId: "blk-1" } },
      deps: { history: async () => historyResult(3, "2026-12-02T09:03:00.000Z", [revRow(3, "recall", null, 2), revRow(2, "edit", "SECRET_EDITED", 1), revRow(1, "create", "SECRET_ORIG")]) },
      code: "block_history",
      match: /v3 \[recall <- v2\]/u,
      forbid: ["SECRET_ORIG", "SECRET_EDITED", "(redacted)"],
    },
    {
      overrides: { command: { kind: "history", blockId: "blk-1" } },
      deps: { history: async () => historyResult(4, null, [revRow(4, "edit", "PUBLIC_AFTER", 3), revRow(3, "restore", "RESTORED", 1), revRow(2, "recall", null, 1), revRow(1, "create", "PRE_SECRET")]) },
      code: "block_history",
      match: /v4 \[edit <- v3\].*PUBLIC_AFTER/u,
      forbid: ["PRE_SECRET"],
    },
    {
      overrides: { command: { kind: "undo", blockId: "blk-1", expectedVersion: 2 } },
      deps: { undo: async (_e, _c, input) => { assert.equal(input.expectedEntityVersion, 2); return { restoredFromRevision: 1, entityVersion: 3 }; } },
      code: "block_undo_restored",
      match: /from v1 \(now v3\)/u,
    },
    {
      overrides: { command: { kind: "undo", blockId: "blk-1", expectedVersion: 2 } },
      deps: { undo: async () => { throw new MessageAuthorityError("block_undo_conflict", 409, "concurrent edit"); } },
      code: "block_undo_conflict",
      match: /concurrently/u,
    },
    {
      overrides: { actorUserId: "u-2", senderId: "u-2" },
      deps: { undo: async () => { throw new MessageAuthorityError("forbidden", 403, "Principal lacks write permission on block home container"); } },
      code: "forbidden",
      match: /home container/u,
    },
    {
      overrides: { command: { kind: "history", blockId: "blk-1" } },
      deps: { history: async () => { throw new MessageAuthorityError("block_revisions_disabled", 403, "disabled for this Space"); } },
      code: "block_revisions_disabled",
    },
  ];
  for (const tc of cases) {
    const res = await runCmd(tc.overrides, tc.deps);
    assert.equal(res.code, tc.code);
    if (tc.match) assert.match(res.text, tc.match);
    for (const s of tc.forbid ?? []) assert.equal(res.text.includes(s), false, s);
  }
  assert.equal(recorded.length, cases.length + 1);
});

test("container_kind isolation: direct SQL queries filter container_kind, page blocks never wake Agents, and Human/Page view fanout stays read-only & authorized", async () => {
  // Static SQL guardrail.
  const directReaders = [];
  const missing = [];
  for (const full of listTsFiles(hubSrcDir)) {
    const code = readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");
    if (!/\bdata\.messages\b/u.test(code)) continue;
    const rel = path.relative(hubSrcDir, full);
    directReaders.push(rel);
    if (!/\bcontainer_kind\b/u.test(code)) missing.push(rel);
  }
  assert.ok(directReaders.length > 0);
  assert.deepEqual(missing, []);

  // Runtime page-block isolation.
  assert.equal(shouldResolveDefaultWorkTarget({ body: "Hi", messageId: "b1", messageKind: "xmatrix.message.text", senderKind: "user", containerKind: "page" }), false);
  const pageMsg = { messageId: "b1", channelId: "page-123", containerKind: "page", sequence: 1, body: "@all @claude:1 run", from: { kind: "user", id: "u-1", label: "Ada" }, sentAt: "2026-12-02T10:00:00.000Z" };
  assert.equal(channelMessageDeliveryIntent(pageMsg), "context");
  assert.equal(agentChannelMessageDeliveryIntent(pageMsg, { agentName: "claude", instanceId: "i-1", channelInstanceId: "1" }), "context");
  assert.equal(committedLiveRouting({ containerKind: "page" }), undefined);
  let scheduled = 0;
  await publishChannelLiveDelivery({}, () => { scheduled += 1; }, "page-123", { messageId: "b1", containerKind: "page", body: "P" });
  assert.equal(scheduled, 0);

  // Human transport rejects non-channel page ids for working_presence & live watch.
  const checked = { wp: [], watch: [] };
  const ws = hydratedHumanSocket("u-1", { focusedChannelId: null, instanceLive: true, workingPresence: true });
  const transport = new HumanRuntimeTransport(
    { async authenticate() { throw new Error("unused"); }, async focusChannel() {}, async disconnected() {} },
    {
      onChannelLiveWatch: async ({ channelId }) => { checked.watch.push(channelId); return false; },
      onHumanWorkingPresence: async ({ channelId }) => { checked.wp.push(channelId); return false; },
    },
  );
  transport.accept(ws);
  assert.equal(transport.rehydrate(ws, ws.deserializeAttachment()), true);
  await transport.handleFrame(ws, JSON.stringify({ type: "user_working_presence", requestId: "req-wp", channelId: "page-not-a-channel", presence: { verb: "editing", blockId: "b1" } }));
  await transport.handleFrame(ws, JSON.stringify({ type: "user_watch_channel_live", requestId: "req-watch", channelId: "page-not-a-channel" }));
  assert.deepEqual(checked, { wp: ["page-not-a-channel"], watch: ["page-not-a-channel"] });
  assert.equal(ws.sent.some((f) => f.type === "working_presence"), false);
  assert.deepEqual(ws.sent.filter((f) => f.type === "error").map((f) => [f.requestId, f.message]), [["req-wp", "Channel not found"], ["req-watch", "Channel not found"]]);

  // Human & PageSession read-only block_updated fanout never leaks to unauthorized users or Agents.
  const allowedHuman = hydratedHumanSocket("u-allowed");
  const deniedHuman = hydratedHumanSocket("u-denied");
  const liveAgent = new AttachedSocket(agentInstanceAttachment({ principal: { ownerUserId: "u-allowed", runId: "ch-non-home:1#1" }, run: { instanceId: "ch-non-home:1", channelId: "ch-non-home" } }));
  const sockets = [allowedHuman, deniedHuman, liveAgent];
  const unused = () => ({ authenticate: async () => { throw new Error("unused"); } });
  const adapter = createRelayRuntimeProductAdapter({ acceptWebSocket: (s) => sockets.push(s), getWebSockets: () => sockets }, { human: unused, agentInstance: unused, machineDaemon: unused });
  const viewFrame = { type: "block_updated", containerId: "ch-non-home", containerKind: "channel", blockId: "blk-1", homeContainerId: "ch-home", homeContainerKind: "channel", entityVersion: 2, body: "Live", readOnlyView: true, updatedAt: "2026-12-02T12:30:00.000Z" };
  assert.equal(adapter.deliverHumanBlockViewFrame(["u-allowed"], viewFrame), 1);
  assert.deepEqual([allowedHuman.sent.length, deniedHuman.sent.length, liveAgent.sent.length], [1, 0, 0]);

  const makePageSock = (attachment) => { const sent = []; return { sent, deserializeAttachment: () => attachment, send: (d) => sent.push(d) }; };
  const pAllowed = makePageSock({ connectionId: "c1", spaceId: "sp-1", pageId: "pg-1", principal: { kind: "user", id: "u-allowed", label: "A" }, canEdit: true, coWriter: false });
  const pDenied = makePageSock({ connectionId: "c2", spaceId: "sp-1", pageId: "pg-1", principal: { kind: "user", id: "u-denied", label: "D" }, canEdit: false, coWriter: false });
  const pAgent = makePageSock({ connectionId: "c3", spaceId: "sp-1", pageId: "pg-1", principal: { kind: "agent", id: "ag-1", label: "Co", conversationId: "ch-co" }, canEdit: true, coWriter: true });
  const pageFrame = { ...viewFrame, containerId: "pg-1", containerKind: "page", entityVersion: 3 };
  assert.deepEqual(deliverPageSessionBlockViewFrame([pAllowed, pDenied, pAgent], { frame: pageFrame, allowedUserIds: ["u-allowed"] }), { ok: true, delivered: 1 });
  const dec = decoding.createDecoder(new Uint8Array(pAllowed.sent[0]));
  assert.equal(decoding.readVarUint(dec), PAGE_MESSAGE_NOTICE);
  assert.deepEqual(JSON.parse(decoding.readVarString(dec)), { type: "block_updated", frame: pageFrame });
  assert.deepEqual([pDenied.sent.length, pAgent.sent.length], [0, 0]);
  assert.deepEqual(deliverPageSessionBlockViewFrame([pAllowed], { frame: { ...pageFrame, readOnlyView: false }, allowedUserIds: ["u-allowed"] }), { ok: false });
});
