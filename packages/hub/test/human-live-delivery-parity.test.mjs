import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  HUMAN_AVATAR_MAX_BYTES, humanAvatarBytesMatchMimeType, humanAvatarMimeType,
  humanAvatarMimeTypeForObjectKey, humanAvatarObjectKey, isHumanAvatarObjectPath,
} from "../../protocol/src/human-avatar.ts";
import { clientCompatibilityRequired } from "../src/client-compatibility-gate.ts";
import {
  accountsWithoutHandle, availableHandleForAccount, backfillHumanHandles, mintHandleForAccount,
} from "../src/human-handle-mint.ts";
import { parseHumanChannelLiveDelivery } from "../src/runtime-transport/channel-live-delivery.ts";
import { parseChannelUpdateDelivery } from "../src/runtime-transport/channel-update-delivery.ts";
import {
  buildHumanMemberPresenceForChannel, createChannelHumanPresenceOverlayer,
  humanMemberIdsForChannel, overlayHumanPresenceOnChannel, visibleHumanUserIds,
} from "../src/runtime-transport/human-live-presence.ts";
import { humanChannelDeliveryFrame, HumanRuntimeTransport } from "../src/runtime-transport/human-port.ts";
import { HumanPresenceDigests } from "../src/runtime-transport/human-presence-digest.ts";
import { channelCatalogJsonResponse } from "../src/runtime-transport/human-presence-fanout.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";

const deliveryInput = (extra = {}) => ({
  channelId: "channel-1", messageId: "message-1", sequence: 7, body: "here is the screenshot",
  from: { kind: "user", label: "Yiming", userId: "user-2", email: "yiming@example.com" },
  sentAt: "2026-08-04T12:00:00.000Z", recipientUserIds: ["user-1"], ...extra,
});

test("human live delivery parity, tombstone/edit admission, contentAuthority, digests, mobile filtering, and 304 focus delta", async () => {
  // 1) Reload parity, optional field omission, unaddressable drop, notifications.
  const full = humanChannelDeliveryFrame(deliveryInput({
    attachments: [{ id: "a1", name: "s.png", contentType: "image/png", size: 1024 }],
    replyTo: { messageId: "m0", author: "L", body: "q" },
    appMentions: [{ token: "@a", appId: "a", appName: "A", status: "available" }],
    mentionReadStatuses: [{ targetId: "u:1", targetKind: "user", label: "Y", status: "unread" }],
    replyToMessageId: "m0", metadata: { xmatrixSystemNotice: true },
  }));
  assert.deepEqual([full.message.attachments.length, full.message.replyToMessageId, full.message.metadata.xmatrixSystemNotice], [1, "m0", true]);
  const empty = humanChannelDeliveryFrame(deliveryInput({ attachments: [], appMentions: [], mentionReadStatuses: [] }));
  for (const k of ["attachments", "replyTo", "appMentions", "mentionReadStatuses", "metadata"]) assert.equal(k in empty.message, false);
  assert.deepEqual([humanChannelDeliveryFrame(deliveryInput({ recipientUserIds: [] })), humanChannelDeliveryFrame(deliveryInput({ sequence: 0 }))], [undefined, undefined]);

  const att = { channelId: "channel-1", unreadAttentionCount: 1, lastMessageId: "m1", lastMessageSequence: 7, primaryTriggerKind: "mention", updatedAt: "2026-08-04T12:00:00.000Z" };
  const notifInput = deliveryInput({ recipientUserIds: ["u1", "u3"], recipientNotifications: [{ userId: "u1", notification: { reason: "mention", attention: att } }] });
  assert.deepEqual(humanChannelDeliveryFrame(notifInput, "u1").notification, { reason: "mention", attention: att });
  assert.equal(humanChannelDeliveryFrame(notifInput, "u3").notification, undefined);

  // 2) Tombstone & edit admission + contentAuthority.
  const at = "2026-10-02T00:00:00.000Z";
  const tomb = humanChannelDeliveryFrame(deliveryInput({ deliveryKind: "update", body: "", deletedAt: at, clientMessageId: "e", recipientNotifications: [{ userId: "user-1", notification: { reason: "direct" } }] }), "user-1");
  assert.deepEqual([tomb.type, tomb.message.deletedAt, "notification" in tomb, "clientMessageId" in tomb], ["channel_message_updated", at, false, false]);
  const tombRaw = { deliveryKind: "update", body: "", entityVersion: 3, deletedAt: at };
  assert.deepEqual(parseChannelUpdateDelivery(tombRaw), { deliveryKind: "update", entityVersion: 3, deletedAt: at });
  for (const bad of [{ deliveryKind: "new" }, { body: "old" }, { entityVersion: 0 }, { deletedAt: "bad" }, { recalledAt: at }, { attachments: [] }, { metadata: {} }, { editedAt: at }]) {
    assert.equal(parseChannelUpdateDelivery({ ...tombRaw, ...bad }), null);
  }
  assert.deepEqual(parseChannelUpdateDelivery({ body: "append" }), {});

  const editDelivery = parseHumanChannelLiveDelivery(deliveryInput({ deliveryKind: "update", entityVersion: 4, editedAt: "2026-12-03T00:30:00.000Z", body: "updated", contentAuthority: { protocolVersion: 1, contentRevision: 19 } }));
  assert.deepEqual(humanChannelDeliveryFrame(editDelivery, "user-1").contentAuthority, { protocolVersion: 1, contentRevision: 19 });
  assert.equal(parseHumanChannelLiveDelivery(deliveryInput({ deliveryKind: "update", entityVersion: 4, editedAt: "2026-12-03T00:30:00.000Z", body: "x", contentAuthority: { protocolVersion: 2, contentRevision: 19 } }))?.contentAuthority, undefined);
  for (const bad of [{ editedAt: undefined }, { editedAt: "bad" }, { body: undefined }, { entityVersion: undefined }, { attachments: [] }]) {
    assert.equal(parseChannelUpdateDelivery({ deliveryKind: "update", body: "new", entityVersion: 2, editedAt: at, ...bad }), null);
  }

  // 3) Presence digests: coalescing, revision ordering, mobile cadence + discard.
  const sentD = [];
  const digests = new HumanPresenceDigests((_s, m) => sentD.push(m), 5);
  const s1 = {}, sMob = {};
  digests.add(s1, { id: "a", instances: [{ id: "i1" }], activity: "first" });
  digests.add(s1, { id: "b", instances: [{ id: "i2" }], activity: "other" });
  digests.add(s1, { id: "a", instances: [{ id: "i1" }], activity: "latest" });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(sentD[0].agents.map((a) => a.activity), ["other", "latest"]);
  digests.addActivity(s1, { instanceId: "c:1", channelId: "c", revision: { version: 3, sequence: 2 }, intent: "old" });
  digests.addActivity(s1, { instanceId: "c:1", channelId: "c", revision: { version: 4, sequence: 1 }, intent: "new" });
  digests.addActivity(s1, { instanceId: "c:1", channelId: "c", revision: { version: 3, sequence: 99 }, intent: "stale" });
  digests.flush(s1);
  assert.equal(sentD[1].activities[0].intent, "new");
  digests.add(sMob, { id: "a", instances: [{ id: "c:1" }], activity: "work" }, 40);
  await new Promise((r) => setTimeout(r, 15));
  digests.discard(sMob);
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(sentD.length, 2);

  // 4) Focused mobile socket filters unfocused presence/activity/events/edits/records while desktop receives all.
  const mobSent = [], deskSent = [];
  const mkWs = (sink) => ({ readyState: 1, send: (raw) => sink.push(JSON.parse(String(raw))), close: () => {} });
  const [mWs, dWs] = [mkWs(mobSent), mkWs(deskSent)];
  const transport = new HumanRuntimeTransport({
    authenticate: async (m) => ({ user: { id: "user-1", name: "Daniel", email: "d@e.com" }, connected: { type: "human_connected", requestId: m.requestId, user: { id: "user-1", name: "Daniel", email: "d@e.com" }, spaces: [] } }),
    focusChannel: async () => undefined, disconnected: async () => {},
  });
  transport.accept(mWs); transport.accept(dWs);
  const caps = ["presence_digest", "presence_coverage", "instance_records_v1"];
  await transport.handleFrame(mWs, JSON.stringify({ type: "human_connect", token: "t", requestId: "rm", device: { client: "ios", platform: "ios", version: "5.0.2", protocolVersion: 2, capabilities: caps } }));
  await transport.handleFrame(dWs, JSON.stringify({ type: "human_connect", token: "t", requestId: "rd", device: { client: "desktop", platform: "macos", version: "5.0.2", protocolVersion: 2, capabilities: caps } }));
  await transport.handleFrame(mWs, JSON.stringify({ type: "user_focus_channel", requestId: "f1", channelId: "ch-focused" }));
  await transport.handleFrame(dWs, JSON.stringify({ type: "user_focus_channel", requestId: "f2", channelId: "ch-focused" }));
  mobSent.length = 0; deskSent.length = 0;

  transport.deliverAgentPresence("user-1", "ch-other", { type: "enhanced_presence", agent: { id: "a1", instances: [{ id: "ch-other:1" }] } }, undefined);
  transport.deliverToUser("user-1", { type: "instance_activity", activities: [{ instanceId: "ch-other:1", channelId: "ch-other", revision: { version: 1, sequence: 1 }, intent: "Run" }] });
  transport.deliverToUser("user-1", { type: "observable_event", event: { id: "e1", type: "channel_member_read_updated", channelId: "ch-other", timestamp: "2026-12-10T00:00:00Z" } });
  transport.deliverToUser("user-1", { type: "observable_event", event: { id: "e2", type: "channel_mention", channelId: "ch-other", timestamp: "2026-12-10T00:00:01Z" } });
  transport.deliverChannelMessage(deliveryInput({ channelId: "ch-other", deliveryKind: "update", entityVersion: 2, editedAt: "2026-12-10T00:00:02.000Z", body: "unfocused" }));
  transport.deliverChannelMessage(deliveryInput({ channelId: "ch-focused", deliveryKind: "update", entityVersion: 2, editedAt: "2026-12-10T00:00:03.000Z", body: "focused" }));
  transport.deliverToUser("user-1", { type: "instance_records", records: [{ id: "ch-other:1", channelId: "ch-other", channelInstanceId: "1", status: "busy" }, { id: "ch-focused:1", channelId: "ch-focused", channelInstanceId: "1", status: "busy" }] });
  assert.deepEqual([
    mobSent.filter((f) => f.type === "observable_event").map((f) => f.event.type),
    mobSent.filter((f) => f.type === "channel_message_updated").map((f) => f.channelId),
    mobSent.filter((f) => f.type === "instance_records").map((f) => f.records.map((r) => r.channelId)),
    deskSent.filter((f) => f.type === "channel_message_updated").length,
  ], [["channel_mention"], ["ch-focused"], [["ch-focused"]], 2]);
  await transport.handleClose(mWs); await transport.handleClose(dWs);

  // 5) PostgresHumanPort.focusChannel 304 cache hit, tail delta, and moved-revision resync.
  const reads = [];
  let rev = 7, deltaMsgs = [];
  const backend = new PostgresHumanPort({
    authenticate: async () => ({ id: "user-1", name: "Daniel", email: "d@e.com" }),
    readHistory: async (i) => {
      reads.push(i);
      return {
        messages: i.afterSequence !== undefined ? deltaMsgs : [{ channelId: "ch-1", messageId: "m1", sequence: 1, body: "edited", sentAt: "2026-12-10T00:00:00.000Z", from: { kind: "agent", id: "ch-1:1", label: "ag" } }],
        hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: rev }, historyHeadSequence: 10,
      };
    },
  });
  const sess = { user: { id: "user-1", name: "Daniel", email: "d@e.com" } };
  const hit = await backend.focusChannel(sess, { channelId: "ch-1", historyLimit: 50, order: "position", knownContentRevision: 7, knownHeadSequence: 10, requestId: "r1" });
  assert.deepEqual([hit.unchanged, hit.messages.length, reads[0].afterSequence], [true, 0, 10]);
  deltaMsgs = [{ channelId: "ch-1", messageId: "m11", sequence: 11, body: "tail", sentAt: "2026-12-10T00:01:00.000Z", from: { kind: "user", id: "user-1", label: "D" } }];
  const delta = await backend.focusChannel(sess, { channelId: "ch-1", historyLimit: 50, order: "position", knownContentRevision: 7, knownHeadSequence: 10, requestId: "r2" });
  assert.deepEqual([delta.unchanged, delta.messages.map((m) => m.messageId)], [true, ["m11"]]);
  rev = 8; deltaMsgs = []; reads.length = 0;
  const resync = await backend.focusChannel(sess, { channelId: "ch-1", historyLimit: 50, order: "position", knownContentRevision: 7, knownHeadSequence: 10, requestId: "r3" });
  assert.deepEqual([resync.unchanged, resync.messages[0].body, reads.length], [undefined, "edited", 2]);
});

test("human avatar validation, magic bytes, member presence overlay, and streamed catalog JSON", async () => {
  assert.equal(HUMAN_AVATAR_MAX_BYTES, 1024 * 1024);
  assert.equal(clientCompatibilityRequired(new Request(`https://hub.test/api/avatars/user-1/${"a".repeat(64)}.webp`)), false);
  for (const [k, want] of [["avatars/u/a.webp", "image/webp"], ["avatars/u/a.png", "image/png"], ["avatars/u/a.jpg", "image/jpeg"], ["avatars/u/a.svg", null], ["avatars/u/a.html", null]]) assert.equal(humanAvatarMimeTypeForObjectKey(k), want);
  for (const [m, want] of [["image/webp", "image/webp"], ["IMAGE/PNG", "image/png"], ["image/jpeg; charset=binary", "image/jpeg"], ["image/svg+xml", null], ["text/html", null], [null, null]]) assert.equal(humanAvatarMimeType(m), want);
  const h = "b".repeat(64);
  assert.deepEqual([isHumanAvatarObjectPath(`u/${h}.webp`), isHumanAvatarObjectPath(`../${h}.webp`), isHumanAvatarObjectPath(`u/${h}.svg`), isHumanAvatarObjectPath(`u/${"b".repeat(63)}.webp`), isHumanAvatarObjectPath(`u/n/${h}.webp`), isHumanAvatarObjectPath("")], [true, false, false, false, false, false]);
  assert.equal(humanAvatarObjectKey("u1", h, "image/jpeg"), `avatars/u1/${h}.jpg`);

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const avi = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]);
  const html = new TextEncoder().encode("<html>");
  assert.deepEqual([
    humanAvatarBytesMatchMimeType(png, "image/png"), humanAvatarBytesMatchMimeType(jpeg, "image/jpeg"), humanAvatarBytesMatchMimeType(webp, "image/webp"),
    humanAvatarBytesMatchMimeType(html, "image/png"), humanAvatarBytesMatchMimeType(png, "image/jpeg"), humanAvatarBytesMatchMimeType(avi, "image/webp"), humanAvatarBytesMatchMimeType(new Uint8Array([0xff, 0xd8]), "image/jpeg"),
  ], [true, true, true, false, false, false, false]);

  // Human member presence & streamed catalog JSON.
  const now = "2026-11-28T21:00:00.000Z";
  const sessions = [{ userId: "online", name: "Online", email: "o@e.com", avatarUrl: "https://e/o.png", lastSeenAt: now, focusedChannelId: "channel-0" }];
  assert.equal(buildHumanMemberPresenceForChannel(["user:offline"], [], "c1").size, 0);
  assert.equal(buildHumanMemberPresenceForChannel(["user:authorized"], sessions, "c1").size, 0);
  const p = buildHumanMemberPresenceForChannel(["user:online"], sessions, "channel-0").get("user:online");
  assert.deepEqual([p.status, p.focused, p.label, p.avatarUrl], ["online", true, "Online", "https://e/o.png"]);
  assert.deepEqual(visibleHumanUserIds(["user:one", "agent:two", "user:one", "user:"]), ["one"]);
  assert.deepEqual(humanMemberIdsForChannel({ mode: "open", spaceId: "s1" }, { s1: ["user:1", "user:2"] }), ["user:1", "user:2"]);
  assert.deepEqual(humanMemberIdsForChannel({ mode: "closed", spaceId: "s1", visibleHumanMemberIds: ["user:1"] }, { s1: ["user:1", "user:2"] }), ["user:1"]);

  const openMembers = { "space-1": ["user:online", "user:offline"], "space-quiet": ["user:offline"] };
  const channels = Array.from({ length: 130 }, (_, i) => ({
    id: `channel-${i}`, spaceId: i === 129 ? "space-quiet" : "space-1", name: `C${i}`, mode: i === 1 ? "closed" : "open",
    ...(i === 1 ? { visibleHumanMemberIds: ["user:offline"] } : {}),
    memberPresence: { [`c-${i}:1`]: { kind: "agent", label: "ag", registration: { ownerUserId: "online", machineId: "m1", harness: "antigravity" }, lastSeenAt: now, instances: [{ id: `c-${i}:1`, channelId: `channel-${i}`, channelInstanceId: "1", label: "ag:1", status: "idle", connectedAt: now, lastSeenAt: now }] } },
    createdBy: "online", createdAt: now, updatedAt: now,
  }));
  const overlay = createChannelHumanPresenceOverlayer(sessions, openMembers);
  assert.deepEqual([overlay(channels[129]) === channels[129], overlay(channels[1]) === channels[1]], [true, true]);
  const catalogSync = { protocolVersion: 1, token: "tok", complete: true, replacedSpaceIds: ["space-1"], removedSpaceIds: [] };
  const parsed = await channelCatalogJsonResponse({ channels, liveHumanSessions: sessions, openChannelHumanMemberIdsBySpace: openMembers, catalogSync }).json();
  const expected = channels.map((c) => overlayHumanPresenceOnChannel(c, sessions, humanMemberIdsForChannel(c, openMembers)));
  assert.deepEqual(parsed, JSON.parse(JSON.stringify({ channels: expected, catalogSync })));
});

test("human handle minting & idempotent backfill over real SQLite COLLATE NOCASE unique index", async () => {
  const schemas = [
    readFileSync(new URL("../migrations/0001_better_auth_schema.sql", import.meta.url), "utf8"),
    readFileSync(new URL("../migrations/0003_human_profile.sql", import.meta.url), "utf8"),
    readFileSync(new URL("../migrations/0006_human_time_zone.sql", import.meta.url), "utf8"),
  ];
  const NOW = "2026-08-19T00:00:00.000Z";
  const makeDb = () => {
    const db = new DatabaseSync(":memory:");
    for (const s of schemas) db.exec(s);
    const d1 = {
      prepare(sql) {
        const stmt = db.prepare(sql);
        const bound = [];
        const api = {
          bind(...a) { bound.push(...a); return api; },
          async first() { return stmt.get(...bound) ?? null; },
          async all() { return { results: stmt.all(...bound) }; },
          async run() { return { meta: { changes: Number(stmt.run(...bound).changes ?? 0) } }; },
        };
        return api;
      },
    };
    let seq = 0;
    const add = ({ id, name, handle = null, completed = false }) => {
      const uid = id || `acct-${String(++seq).padStart(6, "0")}`;
      db.prepare('INSERT INTO "user" ("id", "name", "email", "image", "createdAt", "updatedAt", "handle", "profileVersion", "profileCompletedAt") VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?)').run(uid, name, `${uid}@example.com`, NOW, NOW, handle, completed ? NOW : null);
      return uid;
    };
    const row = (uid) => db.prepare('SELECT "id", "name", "image", "bio", "handle", "profileVersion", "profileCompletedAt" FROM "user" WHERE "id" = ?').get(uid);
    return { db, d1, add, row };
  };

  const f = makeDb();
  const u1 = f.add({ id: "acct-9f3a2c", name: "Legend Wang" });
  const u2 = f.add({ id: "acct-7b1d4e", name: "Legend Wang", completed: true });
  const uCjk = f.add({ id: "acct-cjk111", name: "王力" });
  const uEmail = f.add({ id: "acct-eml222", name: "legend@example.com" });
  const uChosen = f.add({ id: "acct-chs333", name: "Chosen", handle: "legend" });
  f.db.prepare('INSERT INTO "retired_human_handle" ("handle", "userId", "retiredAt") VALUES (?, ?, ?)').run("retired-name", "other", NOW);
  const uRet = f.add({ id: "acct-ret444", name: "Retired Name" });

  const m1 = await mintHandleForAccount(f.d1, f.row(u1), NOW);
  const m2 = await mintHandleForAccount(f.d1, f.row(u2), NOW);
  const mCjk = await mintHandleForAccount(f.d1, f.row(uCjk), NOW);
  const mEmail = await mintHandleForAccount(f.d1, f.row(uEmail), NOW);
  const mChosen = await mintHandleForAccount(f.d1, f.row(uChosen), NOW);
  const mRet = await mintHandleForAccount(f.d1, f.row(uRet), NOW);
  assert.deepEqual(
    [m1.outcome.handle, m1.profile.handleIsTemporary, m2.outcome.handle, m2.profile.handleIsTemporary, mCjk.outcome.handle, mCjk.profile.displayName, mEmail.outcome.handle, mEmail.profile.displayName, mChosen.outcome.skipped, mRet.outcome.handle],
    ["legend-wang", true, "legend-wang-7b1d4e", undefined, "user-cjk111", "王力", "user-eml222", "User eml222", "write_conflict", "retired-name-ret444"],
  );
  // Case-insensitive collision & concurrent write conflict.
  const uCase = f.add({ id: "acct-cas555", name: "LEGEND WANG" });
  assert.equal(await availableHandleForAccount(f.d1, f.row(uCase)), "legend-wang-cas555");
  const stale = f.row(uCase);
  f.db.prepare('UPDATE "user" SET "handle" = ?, "profileVersion" = 4 WHERE "id" = ?').run("chosen-myself", uCase);
  assert.equal((await mintHandleForAccount(f.d1, stale, NOW)).outcome.skipped, "write_conflict");

  // Backfill pagination & idempotency.
  const f2 = makeDb();
  f2.add({ id: "acct-000001", name: "Legend Wang" });
  f2.add({ id: "acct-000002", name: "Yiming Hu" });
  f2.add({ id: "acct-000003", name: "Third Person" });
  f2.add({ id: "acct-000004", name: "Already", handle: "already" });
  assert.equal((await accountsWithoutHandle(f2.d1, 100)).length, 3);
  const p1 = await backfillHumanHandles({ AUTH_DB: f2.d1 }, 2);
  assert.deepEqual([p1.scanned, p1.minted, p1.hasMore], [2, 2, true]);
  const p2 = await backfillHumanHandles({ AUTH_DB: f2.d1 }, 100);
  assert.deepEqual([p2.scanned, p2.minted, p2.hasMore], [1, 1, false]);
  const p3 = await backfillHumanHandles({ AUTH_DB: f2.d1 }, 100);
  assert.deepEqual([p3.scanned, p3.minted], [0, 0]);
});
